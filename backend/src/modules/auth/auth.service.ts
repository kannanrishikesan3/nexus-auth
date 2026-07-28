import { Request } from 'express';
import { redis } from '@config/redis';
import { signAccessToken } from '@config/jwt';
import { hashPassword, verifyPassword } from '@common/utils/hashing';
import { generateNumericCode, generateOpaqueToken } from '@common/utils/tokens';
import { verifyTotpCode } from '@common/utils/totp';
import { decrypt } from '@common/utils/encryption';
import { resolveAuthorization } from '@common/utils/permissions';
import { getEffectiveSessionPolicy, getEffectivePasswordPolicy, getEffectiveAuthSettings } from '@common/utils/session-policy';
import { UnauthorizedError, ConflictError, BadRequestError, ForbiddenError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { isSameDevice } from '@common/utils/device-binding';
import { assertPasswordMeetsPolicy } from '@common/utils/password-policy';
import { revokeSessionNow } from '@common/utils/revocation';
import { MfaSecret } from '@models/mfa-secret.model';
import { Session } from '@models/session.model';
import { RefreshToken } from '@models/refresh-token.model';
import { User } from '@models/user.model';
import { authRepository } from './auth.repository';
import { issueSession, IssuedSession } from './auth-session.service';
import { queueEmail, queueSms } from '@modules/notifications/notify.service';
import { mfaService } from '@modules/mfa/mfa.service';
import {
  RegisterDto,
  LoginDto,
  MfaVerifyDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
} from './dto/auth.dto';

const MFA_PENDING_TTL_SECONDS = 5 * 60;
const MAX_FAILED_ATTEMPTS_WINDOW_MIN = 15;

export class AuthService {
  async register(dto: RegisterDto): Promise<User> {
    const existing = await authRepository.findUserByEmail(dto.email);
    if (existing) throw new ConflictError('An account with this email already exists.');

    // No organization exists yet for a self-registering tenant owner, so this validates against the
    // platform default. Their own policy starts applying from their first password change onward.
    await assertPasswordMeetsPolicy(dto.password, null);
    const passwordHash = await hashPassword(dto.password);
    const user = await authRepository.createUser({ name: dto.name, email: dto.email, passwordHash });
    await authRepository.createDefaultOrganizationForUser(user); // every user needs a home org — see repository comment

    const rawToken = generateOpaqueToken();
    await authRepository.createEmailToken(user.id, 'verify_email', rawToken, new Date(Date.now() + 24 * 3600_000));
    await queueEmail(user.id, user.email, 'verify_email', { name: user.name, token: rawToken });

    return user;
  }

  async verifyEmail(rawToken: string, req: Request): Promise<IssuedSession> {
    const emailToken = await authRepository.findValidEmailToken(rawToken, 'verify_email');
    if (!emailToken) throw new BadRequestError('This verification link is invalid or has expired.');

    const user = await authRepository.findUserById(emailToken.userId);
    if (!user) throw new BadRequestError('This verification link is invalid or has expired.');

    await authRepository.markEmailTokenUsed(emailToken.id);
    await user.update({ status: 'active', emailVerifiedAt: new Date() });

    return issueSession({ req, user, auditAction: 'register.verified_autologin' });
  }

  async login(dto: LoginDto, req: Request): Promise<IssuedSession | { mfaRequired: true; mfaToken: string }> {
    const user = await authRepository.findUserByEmail(dto.email);

    if (!user || !user.passwordHash) {
      await authRepository.recordLoginAttempt(dto.email, req.ip ?? '0.0.0.0', false);
      throw new UnauthorizedError('Invalid email or password.');
    }

    if (user.status === 'suspended') throw new ForbiddenError('This account has been suspended.');
    if (user.status === 'locked' || (user.lockedUntil && user.lockedUntil > new Date())) {
      throw new ForbiddenError('This account is temporarily locked. Please try again later.');
    }
    if (user.status === 'pending_verification') {
      throw new ForbiddenError('Please verify your email address before logging in.');
    }

    const valid = await verifyPassword(user.passwordHash, dto.password);
    await authRepository.recordLoginAttempt(dto.email, req.ip ?? '0.0.0.0', valid);

    if (!valid) {
      // Lockout thresholds come from the tenant's own password policy (Admin > Password Policies),
      // not hardcoded constants — maxAttempts/lockoutMinutes were previously configurable but
      // ignored here.
      const orgIdForPolicy = await authRepository.primaryOrganizationId(user.id);
      const lockoutPolicy = await getEffectivePasswordPolicy(orgIdForPolicy);

      const failures = await authRepository.recentFailedAttemptCount(dto.email, lockoutPolicy.lockoutMinutes);
      if (failures >= lockoutPolicy.maxAttempts) {
        await user.update({ lockedUntil: new Date(Date.now() + lockoutPolicy.lockoutMinutes * 60_000) });
        await recordAudit({
          req,
          action: 'login.account_locked',
          targetType: 'user',
          targetId: user.id,
          organizationId: orgIdForPolicy,
          metadata: { failures, maxAttempts: lockoutPolicy.maxAttempts, lockoutMinutes: lockoutPolicy.lockoutMinutes },
        });
      }
      throw new UnauthorizedError('Invalid email or password.');
    }

    if (user.mfaEnabled) {
      const mfaToken = generateOpaqueToken();
      await redis.set(
        `mfa_pending:${mfaToken}`,
        JSON.stringify({ userId: user.id, rememberMe: dto.rememberMe }),
        'EX',
        MFA_PENDING_TTL_SECONDS,
      );
      return { mfaRequired: true, mfaToken };
    }

    return issueSession({ req, user, rememberMe: dto.rememberMe, auditAction: 'login.success' });
  }

  async verifyMfaAndIssueSession(dto: MfaVerifyDto, req: Request): Promise<IssuedSession> {
    const raw = await redis.get(`mfa_pending:${dto.mfaToken}`);
    if (!raw) throw new UnauthorizedError('This login attempt has expired. Please log in again.');
    const { userId, rememberMe } = JSON.parse(raw) as { userId: number; rememberMe: boolean };

    const user = await authRepository.findUserById(userId);
    if (!user) throw new UnauthorizedError();

    const secret = await MfaSecret.findOne({ where: { userId } });
    if (!secret) throw new UnauthorizedError('MFA is not configured for this account.');

    const isTotpCode = dto.code.length === 6;
    const ok = isTotpCode
      ? verifyTotpCode(decrypt(secret.secretEncrypted.toString()), dto.code)
      : await mfaService.consumeRecoveryCode(userId, dto.code);
    if (!ok) throw new UnauthorizedError('Invalid verification code.');

    await redis.del(`mfa_pending:${dto.mfaToken}`);
    return issueSession({ req, user, rememberMe, auditAction: 'login.mfa_success' });
  }

  async refresh(rawRefreshToken: string, req: Request): Promise<{ accessToken: string; rawRefreshToken: string; expiresAt: Date }> {
    const token = await authRepository.findRefreshTokenByRawValue(rawRefreshToken);
    if (!token || token.revokedAt) throw new UnauthorizedError('Session has been revoked. Please log in again.');

    if (token.usedAt) {
      // Reuse of an already-rotated refresh token — assume theft, kill the whole family.
      await authRepository.revokeRefreshTokenFamily(token.familyId);
      await recordAudit({
        req,
        action: 'refresh.reuse_detected',
        targetType: 'user',
        targetId: token.userId,
        actorId: null,
      });
      throw new UnauthorizedError('Suspicious activity detected. Please log in again.');
    }

    if (token.expiresAt < new Date()) throw new UnauthorizedError('Session has expired. Please log in again.');

    // Sender constraint: this refresh token was issued to one device, and only that device may
    // rotate it. Reuse detection alone doesn't cover the case that matters most — a token lifted
    // from a cookie store and presented from the attacker's machine BEFORE the victim's next
    // refresh. That is a first use, not a reuse, so nothing above catches it.
    //
    // Treated exactly like theft, because that is what it is: the whole family dies, and the
    // audit entry records both fingerprints so the tenant can see where it came from.
    const issuedDevice = await authRepository.findDeviceById(token.deviceId);
    if (issuedDevice && !isSameDevice(issuedDevice.userAgent, req)) {
      await authRepository.revokeRefreshTokenFamily(token.familyId);
      await authRepository.deactivateSession(token.sessionId);
      await revokeSessionNow(token.sessionId);
      await recordAudit({
        req,
        action: 'refresh.device_mismatch',
        targetType: 'user',
        targetId: token.userId,
        actorId: null,
        metadata: {
          deviceId: token.deviceId,
          issuedTo: issuedDevice.userAgent,
          presentedBy: (req.headers['user-agent'] as string) ?? null,
        },
      });
      throw new UnauthorizedError('Suspicious activity detected. Please log in again.');
    }

    const [user, session] = await Promise.all([
      authRepository.findUserById(token.userId),
      Session.findByPk(token.sessionId),
    ]);
    if (!user || !session) throw new UnauthorizedError();
    if (!session.isActive) throw new UnauthorizedError('Session has been revoked. Please log in again.');

    const orgId = await authRepository.primaryOrganizationId(user.id);
    const policy = await getEffectiveSessionPolicy(orgId);

    // Idle timeout: a session untouched for longer than the tenant allows is over, even though
    // the refresh token itself hasn't expired. Enforced here because refresh is the only moment
    // we're guaranteed to see the session again.
    if (policy.idleTimeoutMinutes > 0) {
      const idleMs = Date.now() - new Date(session.lastActiveAt).getTime();
      if (idleMs > policy.idleTimeoutMinutes * 60_000) {
        await authRepository.revokeRefreshTokenFamily(token.familyId);
        await authRepository.deactivateSession(session.id);
        await recordAudit({ req, action: 'session.idle_timeout', targetType: 'user', targetId: user.id, actorId: null, organizationId: orgId });
        throw new UnauthorizedError('Session timed out due to inactivity. Please log in again.');
      }
    }

    await authRepository.markRefreshTokenUsed(token.id);

    const newRaw = generateOpaqueToken();
    await authRepository.createRefreshToken({
      userId: token.userId,
      deviceId: token.deviceId,
      sessionId: token.sessionId,
      rawToken: newRaw,
      familyId: token.familyId,
      expiresAt: token.expiresAt,
    });

    session.lastActiveAt = new Date();
    await session.save();

    const { roles, perms } = await resolveAuthorization(user.id, orgId);
    const accessToken = signAccessToken(
      {
        sub: String(user.id),
        email: user.email,
        org_id: orgId ? String(orgId) : null,
        roles,
        perms,
        perm_version: user.permVersion,
        sid: String(session.id),
      },
      policy.accessTokenTtlMinutes,
    );

    return { accessToken, rawRefreshToken: newRaw, expiresAt: token.expiresAt };
  }

  async logout(sessionId: number, req: Request): Promise<void> {
    const anyTokenInSession = await RefreshToken.findOne({ where: { sessionId } });
    if (anyTokenInSession) await authRepository.revokeRefreshTokenFamily(anyTokenInSession.familyId);
    await authRepository.deactivateSession(sessionId);
    await recordAudit({ req, action: 'logout' });
  }

  async logoutAll(userId: number, req: Request): Promise<void> {
    await authRepository.deactivateAllSessionsForUser(userId);
    await recordAudit({ req, action: 'logout_all' });
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await authRepository.findUserByEmail(dto.email);
    if (!user) return; // no user enumeration
    const rawToken = generateOpaqueToken();
    await authRepository.createPasswordResetToken(user.id, rawToken, new Date(Date.now() + 3600_000));
    await queueEmail(user.id, user.email, 'password_reset', { name: user.name, token: rawToken });
  }

  async resetPassword(dto: ResetPasswordDto, req: Request): Promise<void> {
    const token = await authRepository.findValidPasswordResetToken(dto.token);
    if (!token) throw new BadRequestError('This password reset link is invalid or has expired.');

    await assertPasswordMeetsPolicy(dto.newPassword, await authRepository.primaryOrganizationId(token.userId));
    const passwordHash = await hashPassword(dto.newPassword);
    await authRepository.updatePassword(token.userId, passwordHash);
    await authRepository.markPasswordResetTokenUsed(token.id);
    await authRepository.deactivateAllSessionsForUser(token.userId); // password reset always kills every session

    // Admin-invited users (created with no password) prove email ownership by completing this
    // flow, same as clicking a verify-email link — so an admin-created invite activates here too.
    const user = await authRepository.findUserById(token.userId);
    if (user && user.status === 'pending_verification') {
      await user.update({ status: 'active', emailVerifiedAt: user.emailVerifiedAt ?? new Date() });
    }

    await recordAudit({ req, action: 'password.reset', targetType: 'user', targetId: token.userId, actorId: token.initiatedByAdmin ? req.user?.id ?? null : token.userId });
  }

  async changePassword(userId: number, currentSessionId: number, dto: ChangePasswordDto, req: Request): Promise<void> {
    const user = await authRepository.findUserById(userId);
    if (!user?.passwordHash) throw new BadRequestError('This account has no password set.');

    const valid = await verifyPassword(user.passwordHash, dto.currentPassword);
    if (!valid) throw new UnauthorizedError('Current password is incorrect.');

    await assertPasswordMeetsPolicy(dto.newPassword, await authRepository.primaryOrganizationId(userId));
    const passwordHash = await hashPassword(dto.newPassword);
    await authRepository.updatePassword(userId, passwordHash);

    // Revoke every other session, but keep the one making this request alive.
    const sessions = await Session.findAll({ where: { userId, isActive: true } });
    for (const session of sessions) {
      if (session.id === currentSessionId) continue;
      const anyToken = await RefreshToken.findOne({ where: { sessionId: session.id } });
      if (anyToken) await authRepository.revokeRefreshTokenFamily(anyToken.familyId);
      await authRepository.deactivateSession(session.id);
    }

    await recordAudit({ req, action: 'password.change', targetType: 'user', targetId: userId });
  }

  /**
   * Honors the tenant's "Allow passwordless login" toggle. Returns silently rather than erroring at
   * the request step, matching the existing no-enumeration behaviour — the caller can't distinguish
   * "disabled for this tenant" from "no such user", which is the point.
   */
  private async isPasswordlessAllowedFor(userId: number): Promise<boolean> {
    const orgId = await authRepository.primaryOrganizationId(userId);
    const settings = await getEffectiveAuthSettings(orgId);
    return settings.allowPasswordlessLogin;
  }

  async magicLinkRequest(email: string): Promise<void> {
    const user = await authRepository.findUserByEmail(email);
    if (!user) return; // no user enumeration
    if (!(await this.isPasswordlessAllowedFor(user.id))) return; // tenant disabled passwordless
    const rawToken = generateOpaqueToken();
    await authRepository.createEmailToken(user.id, 'magic_link', rawToken, new Date(Date.now() + 15 * 60_000));
    await queueEmail(user.id, user.email, 'magic_link', { name: user.name, token: rawToken });
  }

  async magicLinkVerify(rawToken: string, req: Request): Promise<IssuedSession> {
    const emailToken = await authRepository.findValidEmailToken(rawToken, 'magic_link');
    if (!emailToken) throw new BadRequestError('This link is invalid or has expired.');
    const user = await authRepository.findUserById(emailToken.userId);
    if (!user) throw new BadRequestError('This link is invalid or has expired.');

    await authRepository.markEmailTokenUsed(emailToken.id);
    return issueSession({ req, user, auditAction: 'login.magic_link' });
  }

  async otpRequest(emailOrPhone: { email?: string; phone?: string }): Promise<void> {
    const user = emailOrPhone.email
      ? await authRepository.findUserByEmail(emailOrPhone.email)
      : await User.findOne({ where: { phone: emailOrPhone.phone } });
    if (!user) return; // no user enumeration
    if (!(await this.isPasswordlessAllowedFor(user.id))) return; // tenant disabled passwordless

    const code = generateNumericCode(6);
    const rawToken = `${user.id}:${code}`; // bound to user id so verify doesn't need to re-resolve by email/phone alone
    await authRepository.createEmailToken(user.id, 'otp', rawToken, new Date(Date.now() + 5 * 60_000));

    if (emailOrPhone.email) await queueEmail(user.id, user.email, 'otp_code', { name: user.name, code });
    else await queueSms(user.id, user.phone as string, `Your Nexus Identity code is ${code}`);
  }

  async otpVerify(emailOrPhone: { email?: string; phone?: string }, code: string, req: Request): Promise<IssuedSession> {
    const user = emailOrPhone.email
      ? await authRepository.findUserByEmail(emailOrPhone.email)
      : await User.findOne({ where: { phone: emailOrPhone.phone } });
    if (!user) throw new UnauthorizedError('Invalid or expired code.');

    const rawToken = `${user.id}:${code}`;
    const emailToken = await authRepository.findValidEmailToken(rawToken, 'otp');
    if (!emailToken) throw new UnauthorizedError('Invalid or expired code.');

    await authRepository.markEmailTokenUsed(emailToken.id);
    return issueSession({ req, user, auditAction: 'login.otp' });
  }
}

export const authService = new AuthService();
