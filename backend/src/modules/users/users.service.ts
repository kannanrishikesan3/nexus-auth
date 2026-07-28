import { Request } from 'express';
import { NotFoundError, BadRequestError, UnauthorizedError, ConflictError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { bumpPermVersion } from '@common/utils/permissions';
import { generateOpaqueToken } from '@common/utils/tokens';
import { verifyPassword } from '@common/utils/hashing';
import { authRepository } from '@modules/auth/auth.repository';
import { queueEmail } from '@modules/notifications/notify.service';
import { ApplicationUser } from '@models/application-user.model';
import { User } from '@models/user.model';
import { getEffectiveAuthSettings } from '@common/utils/session-policy';
import { webauthnService } from '@modules/webauthn/webauthn.service';
import { MFA_REQUIRED_ROLES } from '@modules/auth/auth-session.service';
import { UserRole } from '@models/user-role.model';
import { Role } from '@models/role.model';
import { usersRepository } from './users.repository';
import { toPublicUser } from './user.presenter';
import {
  ListUsersQueryDto,
  AdminCreateUserDto,
  AdminUpdateUserDto,
  UpdateProfileDto,
  RequestEmailChangeDto,
  AssignRoleDto,
  AssignOrganizationDto,
  AssignPermissionDto,
} from './dto/user.dto';

const EMAIL_CHANGE_TOKEN_TTL_MS = 3600_000; // 1 hour

export class UsersService {
  async list(organizationId: number | null, query: ListUsersQueryDto) {
    const { rows, total } = await usersRepository.list(organizationId, query);
    return { data: rows, meta: { page: query.page, pageSize: query.pageSize, total } };
  }

  async getOrThrow(id: number) {
    const user = await usersRepository.findById(id);
    if (!user) throw new NotFoundError('User not found.');
    return user;
  }

  async listRoles(id: number) {
    await this.getOrThrow(id);
    return usersRepository.listRoles(id);
  }

  async listOrganizations(id: number) {
    await this.getOrThrow(id);
    return usersRepository.listOrganizations(id);
  }

  async listPermissionOverrides(id: number) {
    await this.getOrThrow(id);
    return usersRepository.listPermissionOverrides(id);
  }

  async adminCreate(dto: AdminCreateUserDto, req: Request) {
    const existing = await authRepository.findUserByEmail(dto.email);
    if (existing) throw new BadRequestError('A user with this email already exists.');

    const user = await usersRepository.create({ name: dto.name, email: dto.email });

    // Default to the creating admin's own org — the "Create user" dialog doesn't collect one,
    // so without this every admin-created user would end up org-less (same bug as self-registration).
    const organizationId = dto.organizationId ?? req.user!.orgId ?? undefined;
    if (organizationId) await usersRepository.assignOrganization(user.id, organizationId, true);
    if (dto.roleId) await usersRepository.assignRole(user.id, dto.roleId, organizationId ?? null, req.user!.id);

    const rawToken = generateOpaqueToken();
    await authRepository.createPasswordResetToken(user.id, rawToken, new Date(Date.now() + 24 * 3600_000), true);
    await queueEmail(user.id, user.email, 'admin_invite', { name: user.name, token: rawToken });

    await recordAudit({ req, action: 'admin.user.create', targetType: 'user', targetId: user.id });
    return user;
  }

  async adminUpdate(id: number, dto: AdminUpdateUserDto, req: Request) {
    const user = await this.getOrThrow(id);
    await usersRepository.update(user, dto);
    await recordAudit({ req, action: 'admin.user.update', targetType: 'user', targetId: id, metadata: dto });
    return user;
  }

  async delete(id: number, req: Request) {
    const user = await this.getOrThrow(id);
    await usersRepository.softDelete(user);
    await recordAudit({ req, action: 'admin.user.delete', targetType: 'user', targetId: id });
  }

  async suspend(id: number, suspend: boolean, req: Request) {
    const user = await this.getOrThrow(id);
    await usersRepository.setStatus(user, suspend ? 'suspended' : 'active');
    if (suspend) await authRepository.deactivateAllSessionsForUser(id);
    await recordAudit({ req, action: suspend ? 'admin.user.suspend' : 'admin.user.unsuspend', targetType: 'user', targetId: id });
  }

  async lock(id: number, lock: boolean, req: Request) {
    const user = await this.getOrThrow(id);
    await usersRepository.setLock(user, lock ? new Date(Date.now() + 24 * 3600_000) : null);
    await recordAudit({ req, action: lock ? 'admin.user.lock' : 'admin.user.unlock', targetType: 'user', targetId: id });
  }

  async adminResetPassword(id: number, req: Request) {
    const user = await this.getOrThrow(id);
    const rawToken = generateOpaqueToken();
    await authRepository.createPasswordResetToken(user.id, rawToken, new Date(Date.now() + 3600_000), true);
    await queueEmail(user.id, user.email, 'password_reset', { name: user.name, token: rawToken });
    await recordAudit({ req, action: 'admin.user.password_reset', targetType: 'user', targetId: id });
  }

  async verifyEmail(id: number, req: Request) {
    const user = await this.getOrThrow(id);
    await usersRepository.verifyEmail(user);
    await recordAudit({ req, action: 'admin.user.verify_email', targetType: 'user', targetId: id });
  }

  async resetMfa(id: number, req: Request) {
    await this.getOrThrow(id);
    await usersRepository.resetMfa(id);
    await recordAudit({ req, action: 'admin.user.mfa_reset', targetType: 'user', targetId: id });
  }

  async assignRole(id: number, dto: AssignRoleDto, req: Request) {
    await this.getOrThrow(id);
    await usersRepository.assignRole(id, dto.roleId, dto.organizationId ?? null, req.user!.id);
    await bumpPermVersion(id);
    await recordAudit({ req, action: 'admin.user.role_assign', targetType: 'user', targetId: id, metadata: dto });
  }

  async removeRole(id: number, roleId: number, organizationId: number | null, req: Request) {
    await this.getOrThrow(id);
    await usersRepository.removeRole(id, roleId, organizationId);
    await bumpPermVersion(id);
    await recordAudit({ req, action: 'admin.user.role_remove', targetType: 'user', targetId: id, metadata: { roleId, organizationId } });
  }

  async assignOrganization(id: number, dto: AssignOrganizationDto, req: Request) {
    await this.getOrThrow(id);
    await usersRepository.assignOrganization(id, dto.organizationId, dto.isPrimary);
    await recordAudit({ req, action: 'admin.user.org_assign', targetType: 'user', targetId: id, metadata: dto });
  }

  async assignPermission(id: number, dto: AssignPermissionDto, req: Request) {
    await this.getOrThrow(id);
    await usersRepository.assignPermission(id, dto.permissionId, dto.organizationId ?? null, dto.effect);
    await bumpPermVersion(id);
    await recordAudit({ req, action: 'admin.user.perm_assign', targetType: 'user', targetId: id, metadata: dto });
  }

  /**
   * Whether this organization's "Require MFA for admin roles" setting obliges this user to enroll
   * before they can use anything else. Kept next to resolveAccountType because both answer
   * "what is this person allowed to do right now" for the /me response.
   */
  async isMfaEnrollmentRequired(user: User, roles: string[], orgId: number | null): Promise<boolean> {
    if (user.mfaEnabled) return false;
    // A passkey satisfies the requirement — see auth-session.service for why.
    if (await webauthnService.hasPasskey(user.id)) return false;
    const settings = await getEffectiveAuthSettings(orgId);
    if (!settings.requireMfaForAdmins) return false;
    return roles.some((r) => MFA_REQUIRED_ROLES.includes(r));
  }

  /**
   * 'end_user' = provisioned into a customer's application (see modules/provisioning) and has no
   * standing of their own in Nexus. 'tenant' = registered with Nexus directly, owns/works in an
   * organization, and is entitled to the Nexus dashboard.
   */
  async resolveAccountType(userId: number): Promise<'tenant' | 'end_user'> {
    const applicationLinks = await ApplicationUser.count({ where: { userId } });
    if (applicationLinks === 0) return 'tenant';

    // Defensive: a person could legitimately be both (a tenant owner who also uses one of their
    // own products). Tenant standing wins — it's the more privileged, and losing dashboard access
    // to your own Nexus account because you signed up for your own app would be a nasty bug.
    const ownedRoles = await UserRole.findAll({ where: { userId }, include: [Role] });
    const hasTenantRole = ownedRoles.some((userRole) => {
      const role = (userRole as unknown as { Role?: Role }).Role;
      return role && role.name !== 'user' && role.name !== 'guest';
    });
    return hasTenantRole ? 'tenant' : 'end_user';
  }

  // ---- Self-service ----
  async updateOwnProfile(userId: number, dto: UpdateProfileDto) {
    const user = await this.getOrThrow(userId);
    await usersRepository.update(user, dto);
    return user;
  }

  /**
   * Step 1 of changing your email: prove you own the account (password), and start the process
   * with a token mailed to the NEW address. The email itself doesn't change until that token is
   * confirmed — see confirmEmailChange(). No enumeration: always returns the same generic result.
   */
  async requestEmailChange(userId: number, dto: RequestEmailChangeDto, req: Request): Promise<void> {
    const user = await this.getOrThrow(userId);
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, dto.password))) {
      throw new UnauthorizedError('Incorrect password.');
    }
    if (dto.newEmail === user.email) throw new BadRequestError('That is already your current email address.');

    const takenByOther = await authRepository.findUserByEmail(dto.newEmail);
    if (takenByOther && takenByOther.id !== user.id) {
      // Silently no-op — don't reveal that another account holds this email.
      return;
    }

    await user.update({ pendingEmail: dto.newEmail });

    const rawToken = generateOpaqueToken();
    await authRepository.createEmailToken(user.id, 'change_email', rawToken, new Date(Date.now() + EMAIL_CHANGE_TOKEN_TTL_MS));
    await queueEmail(user.id, dto.newEmail, 'change_email', { name: user.name, token: rawToken });
    // Old address gets a heads-up too, so a compromised account's owner notices the attempt.
    await queueEmail(user.id, user.email, 'email_change_requested', { name: user.name, newEmail: dto.newEmail });

    await recordAudit({ req, action: 'user.email_change_requested', targetType: 'user', targetId: user.id, metadata: { newEmail: dto.newEmail } });
  }

  /** Step 2: the link in that email lands here. Public route — the token itself is the proof. */
  async confirmEmailChange(rawToken: string, req: Request) {
    const emailToken = await authRepository.findValidEmailToken(rawToken, 'change_email');
    if (!emailToken) throw new BadRequestError('This confirmation link is invalid or has expired.');

    const user = await this.getOrThrow(emailToken.userId);
    if (!user.pendingEmail) throw new BadRequestError('There is no pending email change for this account.');

    const takenByOther = await authRepository.findUserByEmail(user.pendingEmail);
    if (takenByOther && takenByOther.id !== user.id) {
      await user.update({ pendingEmail: null });
      throw new ConflictError('That email address was claimed by another account in the meantime. Please start over.');
    }

    const previousEmail = user.email;
    await user.update({ email: user.pendingEmail, pendingEmail: null, emailVerifiedAt: new Date() });
    await authRepository.markEmailTokenUsed(emailToken.id);

    await recordAudit({
      req,
      action: 'user.email_change_confirmed',
      targetType: 'user',
      targetId: user.id,
      actorId: user.id,
      metadata: { from: previousEmail, to: user.email },
    });

    return toPublicUser(user);
  }
}

export const usersService = new UsersService();
