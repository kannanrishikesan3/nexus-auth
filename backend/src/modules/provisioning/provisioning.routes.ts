import { Router } from 'express';
import { hashPassword } from '@common/utils/hashing';
import { authenticateApplication } from '@middleware/authenticate-application.middleware';
import { validate } from '@middleware/validate.middleware';
import { recordAudit } from '@middleware/audit-log.middleware';
import { authRepository } from '@modules/auth/auth.repository';
import { Role } from '@models/role.model';
import { UserRole } from '@models/user-role.model';
import { OrganizationMember } from '@models/organization-member.model';
import { ApplicationUser } from '@models/application-user.model';
import { User } from '@models/user.model';
import { provisionUserSchema } from './dto/provisioning.dto';

export const provisioningRouter = Router();
provisioningRouter.use(authenticateApplication);

/**
 * POST /provision — called by an application's own backend right after IT has proven a password
 * correct, to bring that end user into Nexus.
 *
 * The user becomes an END USER of the calling application, inside that application's
 * organization, with the plain `user` role. They deliberately get NO organization of their own
 * and NO admin role — an end user of a customer's product must never be able to reach the Nexus
 * admin console. (Contrast with self-registration in auth.service.ts, where the registrant IS a
 * new tenant owner and does get their own organization + admin role.)
 */
provisioningRouter.post('/', validate(provisionUserSchema), async (req, res) => {
  const { email, name, password } = req.body;
  const { applicationId, organizationId } = req.applicationContext!;
  const passwordHash = await hashPassword(password);

  const existing = await authRepository.findUserByEmail(email);
  const user = existing ?? (await User.create({ name, email, passwordHash, status: 'active', emailVerifiedAt: new Date() }));

  if (existing) {
    // Only lift a still-pending account to active (a password just proven correct by the calling
    // application is as good as our own verification) — never override an admin-imposed
    // suspended/locked status.
    const nextStatus = existing.status === 'pending_verification' ? 'active' : existing.status;

    // Adopt the caller's password ONLY for an account that has none here yet — a fresh migration,
    // or an invite that was never completed. Once Nexus holds a password, Nexus owns it.
    //
    // This used to overwrite unconditionally, on the theory that it kept passwords in sync during a
    // migration. It did the opposite: integrations call /provision after their own local check
    // succeeds, so a Nexus password change would be silently reverted to the legacy value on the
    // owner's next login — and any stale or compromised legacy hash became a way to reset the Nexus
    // password. A rotation in Nexus must stick.
    await existing.update({
      ...(existing.passwordHash ? {} : { passwordHash }),
      status: nextStatus,
      emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
    });
  }

  // Idempotent membership + role + application linkage, so this endpoint is safe to call on
  // every login of the calling system (which is how passwords stay in sync during a migration).
  await OrganizationMember.findOrCreate({
    where: { organizationId, userId: user.id },
    defaults: { organizationId, userId: user.id, isPrimary: true },
  });

  const endUserRole = await Role.findOne({ where: { name: 'user', organizationId: null } });
  if (endUserRole) {
    await UserRole.findOrCreate({
      where: { userId: user.id, roleId: endUserRole.id, organizationId },
      defaults: { userId: user.id, roleId: endUserRole.id, organizationId, grantedBy: null },
    });
  }

  await ApplicationUser.findOrCreate({
    where: { applicationId, userId: user.id },
    defaults: { applicationId, userId: user.id },
  });

  await recordAudit({
    req,
    action: existing ? 'provisioning.end_user_synced' : 'provisioning.end_user_created',
    targetType: 'user',
    targetId: user.id,
    actorId: null,
    organizationId,
    metadata: { applicationId },
  });

  res.status(existing ? 200 : 201).json({ userId: user.id, created: !existing });
});
