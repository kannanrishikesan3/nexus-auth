import { Router } from 'express';
import { authenticateApplication } from '@middleware/authenticate-application.middleware';
import { PasswordPolicy } from '@models/password-policy.model';
import { SessionPolicy } from '@models/session-policy.model';
import { AuthSettings } from '@models/auth-settings.model';

export const applicationPolicyRouter = Router();
applicationPolicyRouter.use(authenticateApplication);

/**
 * GET /policy — the effective policy for the calling application's tenant, so an integrating
 * product enforces what the tenant admin actually configured in Nexus (Admin > Password
 * Policies / Session Policies / Auth Settings) instead of its own hardcoded rules.
 *
 * findOrCreate rather than a null check: every organization is entitled to a policy, and
 * defaulting here means a tenant that never visited those pages still gets sane enforcement.
 */
applicationPolicyRouter.get('/', async (req, res) => {
  const { organizationId } = req.applicationContext!;

  const [passwordPolicy] = await PasswordPolicy.findOrCreate({
    where: { organizationId },
    defaults: { organizationId },
  });
  const [sessionPolicy] = await SessionPolicy.findOrCreate({
    where: { organizationId },
    defaults: { organizationId },
  });
  const [authSettings] = await AuthSettings.findOrCreate({
    where: { organizationId },
    defaults: { organizationId },
  });

  res.json({
    // The tenant this credential belongs to. An SDK needs it to reject a token minted for a DIFFERENT
    // organization: a valid Nexus token is not automatically a token for YOUR product, and without
    // this an admin of tenant A passes a role check inside tenant B's application.
    organizationId,
    password: {
      minLength: passwordPolicy.minLength,
      requireUpper: passwordPolicy.requireUpper,
      requireNumber: passwordPolicy.requireNumber,
      requireSymbol: passwordPolicy.requireSymbol,
      historyCount: passwordPolicy.historyCount,
      maxAgeDays: passwordPolicy.maxAgeDays,
      maxAttempts: passwordPolicy.maxAttempts,
      lockoutMinutes: passwordPolicy.lockoutMinutes,
    },
    session: {
      accessTokenTtlMinutes: sessionPolicy.accessTokenTtlMinutes,
      refreshTokenTtlDays: sessionPolicy.refreshTokenTtlDays,
      idleTimeoutMinutes: sessionPolicy.idleTimeoutMinutes,
      concurrentSessionLimit: sessionPolicy.concurrentSessionLimit,
    },
    auth: {
      allowSignup: authSettings.allowSignup,
      allowSocialLogin: authSettings.allowSocialLogin,
      allowPasswordlessLogin: authSettings.allowPasswordlessLogin,
      requireMfaForAdmins: authSettings.requireMfaForAdmins,
    },
  });
});
