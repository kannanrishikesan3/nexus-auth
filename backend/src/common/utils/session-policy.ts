import { redis } from '@config/redis';
import { SessionPolicy } from '@models/session-policy.model';
import { PasswordPolicy } from '@models/password-policy.model';
import { AuthSettings } from '@models/auth-settings.model';
import { env } from '@config/env';

export interface EffectiveSessionPolicy {
  accessTokenTtlMinutes: number;
  refreshTokenTtlDays: number;
  idleTimeoutMinutes: number;
  concurrentSessionLimit: number | null;
}

/**
 * The tenant's session policy, cached in Redis under the `policy:{orgId}` key the design doc
 * reserves for it. Session issuance sits on the hottest path in the system, so it must not add a
 * DB round-trip per login; the cache is invalidated by policies.service.ts on save.
 *
 * Falls back to the platform env defaults when there's no organization (a user not yet attached to
 * one) or the lookup fails — a policy read must never be able to block a login.
 */
export async function getEffectiveSessionPolicy(organizationId: number | null): Promise<EffectiveSessionPolicy> {
  const fallback: EffectiveSessionPolicy = {
    accessTokenTtlMinutes: env.jwt.accessTtlMin,
    refreshTokenTtlDays: env.refreshToken.ttlDaysRememberMe,
    idleTimeoutMinutes: 0, // 0 = no idle timeout
    concurrentSessionLimit: null,
  };
  if (organizationId === null) return fallback;

  const cacheKey = `policy:${organizationId}`;
  try {
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as EffectiveSessionPolicy;

    const policy = await SessionPolicy.findOne({ where: { organizationId } });
    if (!policy) return fallback;

    const effective: EffectiveSessionPolicy = {
      accessTokenTtlMinutes: policy.accessTokenTtlMinutes,
      refreshTokenTtlDays: policy.refreshTokenTtlDays,
      idleTimeoutMinutes: policy.idleTimeoutMinutes,
      concurrentSessionLimit: policy.concurrentSessionLimit,
    };
    await redis.set(cacheKey, JSON.stringify(effective), 'EX', 300);
    return effective;
  } catch {
    return fallback;
  }
}

/**
 * The tenant's full password policy. Named "Lockout" originally because only the lockout half was
 * read; the complexity half was published to integrating products but never enforced by Nexus
 * itself. Both halves come from one row, so they are cached together.
 */
export interface EffectivePasswordPolicy {
  minLength: number;
  requireUpper: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  maxAttempts: number;
  lockoutMinutes: number;
}

/**
 * The tenant's failed-login lockout thresholds. Separate cache key from the session policy since
 * it's read on the failure path only, and a permissive fallback would be wrong here — if we can't
 * read the policy we still want *some* lockout, so the defaults mirror the DB column defaults.
 */
export async function getEffectivePasswordPolicy(organizationId: number | null): Promise<EffectivePasswordPolicy> {
  // Platform defaults, used for org-less users and whenever the lookup fails. minLength 12 matches
  // what the DTOs previously hardcoded, so nothing gets weaker by introducing this.
  const fallback: EffectivePasswordPolicy = {
    minLength: 12,
    requireUpper: false,
    requireNumber: false,
    requireSymbol: false,
    maxAttempts: 5,
    lockoutMinutes: 15,
  };
  if (organizationId === null) return fallback;

  const cacheKey = `lockout-policy:${organizationId}`;
  try {
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as EffectivePasswordPolicy;

    const policy = await PasswordPolicy.findOne({ where: { organizationId } });
    if (!policy) return fallback;

    const effective: EffectivePasswordPolicy = {
      minLength: policy.minLength,
      requireUpper: policy.requireUpper,
      requireNumber: policy.requireNumber,
      requireSymbol: policy.requireSymbol,
      maxAttempts: policy.maxAttempts,
      lockoutMinutes: policy.lockoutMinutes,
    };
    await redis.set(cacheKey, JSON.stringify(effective), 'EX', 300);
    return effective;
  } catch {
    return fallback;
  }
}

export interface EffectiveAuthSettings {
  allowSignup: boolean;
  allowSocialLogin: boolean;
  allowPasswordlessLogin: boolean;
  requireMfaForAdmins: boolean;
}

/**
 * The tenant's Auth Settings toggles (Admin > Auth Settings). Permissive fallback: if there's no
 * organization or the lookup fails we must not start refusing logins that worked a moment ago.
 */
export async function getEffectiveAuthSettings(organizationId: number | null): Promise<EffectiveAuthSettings> {
  const fallback: EffectiveAuthSettings = {
    allowSignup: true,
    allowSocialLogin: true,
    allowPasswordlessLogin: true,
    requireMfaForAdmins: false,
  };
  if (organizationId === null) return fallback;

  const cacheKey = `auth-settings:${organizationId}`;
  try {
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as EffectiveAuthSettings;

    const settings = await AuthSettings.findOne({ where: { organizationId } });
    if (!settings) return fallback;

    const effective: EffectiveAuthSettings = {
      allowSignup: settings.allowSignup,
      allowSocialLogin: settings.allowSocialLogin,
      allowPasswordlessLogin: settings.allowPasswordlessLogin,
      requireMfaForAdmins: settings.requireMfaForAdmins,
    };
    await redis.set(cacheKey, JSON.stringify(effective), 'EX', 300);
    return effective;
  } catch {
    return fallback;
  }
}
