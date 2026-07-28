import { Request } from 'express';
import { env } from '@config/env';
import { signAccessToken } from '@config/jwt';
import { resolveAuthorization } from '@common/utils/permissions';
import { generateOpaqueToken, generateUuid, sha256Hex } from '@common/utils/tokens';
import { resolveLocation } from '@common/utils/geoip';
import { getEffectiveSessionPolicy, getEffectiveAuthSettings } from '@common/utils/session-policy';
import { recordAudit, recordActivity } from '@middleware/audit-log.middleware';
import { authRepository } from './auth.repository';
import { User } from '@models/user.model';
import { WebauthnCredential } from '@models/webauthn-credential.model';

async function hasPasskey(userId: number): Promise<boolean> {
  return (await WebauthnCredential.count({ where: { userId } })) > 0;
}

/** Roles the tenant's "Require MFA for admin roles" toggle applies to. */
export const MFA_REQUIRED_ROLES = ['super_admin', 'admin', 'manager', 'support', 'auditor', 'developer'];

export interface IssuedSession {
  accessToken: string;
  rawRefreshToken: string;
  refreshTokenExpiresAt: Date;
  user: User;
  /**
   * True when the tenant requires MFA for this user's role but they haven't enrolled yet. The
   * session IS issued — they need it to reach the enrollment page — but clients must funnel them
   * to MFA setup and withhold everything else until it's done. Blocking login outright would lock
   * out the very admin who just enabled the policy.
   */
  mfaEnrollmentRequired: boolean;
}

/**
 * The single place that turns "we've confirmed this is the user" into a live session.
 * Every login path — password, MFA-gated, magic link, OTP, OAuth callback, and the
 * post-verification auto-login — funnels through here so the session/device/audit
 * bookkeeping never drifts between paths.
 */
export async function issueSession(params: {
  req: Request;
  user: User;
  rememberMe?: boolean;
  auditAction: string;
}): Promise<IssuedSession> {
  const { req, user, rememberMe = false, auditAction } = params;

  const ipAddress = req.ip ?? '0.0.0.0';
  const userAgent = (req.headers['user-agent'] as string) ?? null;
  const fingerprint = sha256Hex(`${userAgent ?? 'unknown'}::${ipAddress}`);
  const label = userAgent ? summarizeUserAgent(userAgent) : null;

  const device = await authRepository.upsertDevice(user.id, fingerprint, userAgent, label);

  const orgId = await authRepository.primaryOrganizationId(user.id);
  // The tenant's own session policy governs lifetimes and concurrency (Admin > Session Policies),
  // not platform env defaults — those are only the fallback for users with no organization.
  const policy = await getEffectiveSessionPolicy(orgId);

  // rememberMe still shortens the session, but bounded by the tenant's configured maximum.
  const ttlDays = rememberMe
    ? policy.refreshTokenTtlDays
    : Math.min(env.refreshToken.ttlDaysSession, policy.refreshTokenTtlDays);
  const sessionExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
  const session = await authRepository.createSession(
    user.id,
    device.id,
    ipAddress,
    resolveLocation(ipAddress),
    sessionExpiresAt,
  );

  // Concurrent-session limit: retire the oldest sessions once this login pushes the user over it.
  // Done after creating the new session so the person logging in now always keeps their session.
  if (policy.concurrentSessionLimit !== null) {
    await authRepository.enforceConcurrentSessionLimit(user.id, policy.concurrentSessionLimit, session.id);
  }

  const { roles, perms } = await resolveAuthorization(user.id, orgId);

  const rawRefreshToken = generateOpaqueToken();
  const familyId = generateUuid();
  await authRepository.createRefreshToken({
    userId: user.id,
    deviceId: device.id,
    sessionId: session.id,
    rawToken: rawRefreshToken,
    familyId,
    expiresAt: sessionExpiresAt,
  });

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

  await user.update({ lastLoginAt: new Date() });
  await recordAudit({
    req,
    action: auditAction,
    targetType: 'user',
    targetId: user.id,
    organizationId: orgId,
    // Tags which integration originated this login, when the caller identified itself via
    // X-Client-Key (see identifyClientApiKey) — absent for our own frontend's direct logins.
    // Which integration this login arrived through: an application (SDK, identified by client ID) or
    // a tenant API key. Absent for our own frontend's direct logins.
    metadata: req.applicationContext
      ? { viaApplicationId: req.applicationContext.applicationId, viaApplicationName: req.applicationContext.applicationName }
      : req.apiKeyContext
        ? { viaApiKeyId: req.apiKeyContext.apiKeyId, viaApiKeyName: req.apiKeyContext.apiKeyName }
        : undefined,
  });
  await recordActivity(user.id, auditAction, ipAddress);

  const authSettings = await getEffectiveAuthSettings(orgId);
  // A passkey satisfies the requirement on its own. It is already two factors — the authenticator
  // plus the biometric or PIN that released it — and unlike TOTP it cannot be relayed by a
  // look-alike site. Insisting on TOTP as well would push users toward the weaker option.
  const mfaEnrollmentRequired =
    authSettings.requireMfaForAdmins &&
    !user.mfaEnabled &&
    !(await hasPasskey(user.id)) &&
    roles.some((r) => MFA_REQUIRED_ROLES.includes(r));

  return { accessToken, rawRefreshToken, refreshTokenExpiresAt: sessionExpiresAt, user, mfaEnrollmentRequired };
}

function summarizeUserAgent(userAgent: string): string {
  const browser = /Chrome/.test(userAgent) ? 'Chrome' : /Firefox/.test(userAgent) ? 'Firefox' : /Safari/.test(userAgent) ? 'Safari' : 'Browser';
  const os = /Windows/.test(userAgent) ? 'Windows' : /Mac OS/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : /Android/.test(userAgent) ? 'Android' : /iPhone|iPad/.test(userAgent) ? 'iOS' : 'Unknown OS';
  return `${browser} on ${os}`;
}

export const REFRESH_COOKIE_NAME = 'nx_refresh';

export function refreshCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: env.nodeEnv !== 'development',
    sameSite: 'strict' as const,
    domain: env.cookieDomain,
    path: '/api/v1/auth',
    expires: expiresAt,
  };
}
