import { Op } from 'sequelize';
import { User, UserCreationAttributes } from '@models/user.model';
import { EmailToken, EmailTokenType } from '@models/email-token.model';
import { PasswordResetToken } from '@models/password-reset-token.model';
import { Device } from '@models/device.model';
import { Session } from '@models/session.model';
import { RefreshToken } from '@models/refresh-token.model';
import { LoginAttempt } from '@models/login-attempt.model';
import { OAuthAccount, OAuthProvider } from '@models/oauth-account.model';
import { Organization } from '@models/organization.model';
import { OrganizationMember } from '@models/organization-member.model';
import { PasswordPolicy } from '@models/password-policy.model';
import { SessionPolicy } from '@models/session-policy.model';
import { Role } from '@models/role.model';
import { UserRole } from '@models/user-role.model';
import { sha256Hex } from '@common/utils/tokens';
import { revokeSessionNow, revokeSessionsNow } from '@common/utils/revocation';

export class AuthRepository {
  findUserByEmail(email: string) {
    return User.findOne({ where: { email } });
  }

  findUserById(id: number) {
    return User.findByPk(id);
  }

  createUser(attrs: UserCreationAttributes) {
    return User.create(attrs);
  }

  async primaryOrganizationId(userId: number): Promise<number | null> {
    const membership = await OrganizationMember.findOne({ where: { userId, isPrimary: true } });
    return membership?.organizationId ?? null;
  }

  /**
   * Every user needs a "home" organization — API keys, webhooks, and most of the admin console
   * are org-scoped, so a user with no membership at all gets a hard 403 the moment they touch
   * any of that. Self-registration (email/password or first-time OAuth) never created one, which
   * is exactly the bug this fixes: the new org makes the just-registered user its own Admin.
   */
  async createDefaultOrganizationForUser(user: User): Promise<Organization> {
    const base = (user.email.split('@')[0] || 'workspace').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'workspace';
    let slug = base;
    for (let suffix = 1; await Organization.findOne({ where: { slug } }); suffix += 1) {
      slug = `${base}-${suffix}`;
    }

    const org = await Organization.create({ name: `${user.name}'s Organization`, slug, plan: 'free', status: 'active' });
    await PasswordPolicy.create({ organizationId: org.id });
    await SessionPolicy.create({ organizationId: org.id });
    await OrganizationMember.create({ organizationId: org.id, userId: user.id, isPrimary: true });

    const adminRole = await Role.findOne({ where: { name: 'admin', organizationId: null } });
    if (adminRole) {
      await UserRole.create({ userId: user.id, roleId: adminRole.id, organizationId: org.id, grantedBy: null });
    }

    return org;
  }

  createEmailToken(userId: number, type: EmailTokenType, rawToken: string, expiresAt: Date) {
    return EmailToken.create({ userId, type, tokenHash: sha256Hex(rawToken), expiresAt });
  }

  findValidEmailToken(rawToken: string, type: EmailTokenType) {
    return EmailToken.findOne({
      where: { tokenHash: sha256Hex(rawToken), type, usedAt: { [Op.is]: null }, expiresAt: { [Op.gt]: new Date() } },
    });
  }

  markEmailTokenUsed(id: number) {
    return EmailToken.update({ usedAt: new Date() }, { where: { id } });
  }

  createPasswordResetToken(userId: number, rawToken: string, expiresAt: Date, initiatedByAdmin = false) {
    return PasswordResetToken.create({ userId, tokenHash: sha256Hex(rawToken), expiresAt, initiatedByAdmin });
  }

  findValidPasswordResetToken(rawToken: string) {
    return PasswordResetToken.findOne({
      where: { tokenHash: sha256Hex(rawToken), usedAt: { [Op.is]: null }, expiresAt: { [Op.gt]: new Date() } },
    });
  }

  markPasswordResetTokenUsed(id: number) {
    return PasswordResetToken.update({ usedAt: new Date() }, { where: { id } });
  }

  async upsertDevice(userId: number, fingerprint: string, userAgent: string | null, label: string | null) {
    const [device] = await Device.findOrCreate({
      where: { userId, fingerprint },
      defaults: { userId, fingerprint, userAgent, label },
    });
    device.lastSeenAt = new Date();
    if (userAgent) device.userAgent = userAgent;
    await device.save();
    return device;
  }

  createSession(userId: number, deviceId: number, ipAddress: string, location: string | null, expiresAt: Date) {
    return Session.create({ userId, deviceId, ipAddress, location, expiresAt });
  }

  /** The device a refresh token was issued to — used to sender-constrain rotation. */
  findDeviceById(deviceId: number) {
    return Device.findByPk(deviceId);
  }

  createRefreshToken(params: {
    userId: number;
    deviceId: number;
    sessionId: number;
    rawToken: string;
    familyId: string;
    expiresAt: Date;
  }) {
    return RefreshToken.create({
      userId: params.userId,
      deviceId: params.deviceId,
      sessionId: params.sessionId,
      tokenHash: sha256Hex(params.rawToken),
      familyId: params.familyId,
      expiresAt: params.expiresAt,
    });
  }

  findRefreshTokenByRawValue(rawToken: string) {
    return RefreshToken.findOne({ where: { tokenHash: sha256Hex(rawToken) } });
  }

  markRefreshTokenUsed(id: number) {
    return RefreshToken.update({ usedAt: new Date() }, { where: { id } });
  }

  revokeRefreshTokenFamily(familyId: string) {
    return RefreshToken.update({ revokedAt: new Date() }, { where: { familyId, revokedAt: { [Op.is]: null } } });
  }

  async deactivateSession(sessionId: number) {
    // Publish to the revocation set as well as flipping the DB flag, so any already-issued access
    // token bearing this sid stops working immediately rather than at its natural expiry.
    await revokeSessionNow(sessionId);
    return Session.update({ isActive: false }, { where: { id: sessionId } });
  }

  /**
   * Retires the user's oldest active sessions until only `limit` remain, always keeping
   * `keepSessionId` (the session being created right now) — someone logging in should never be
   * the one kicked out by their own login. Revokes each retired session's refresh-token family
   * too, otherwise a retired session could resurrect itself on next refresh.
   */
  async enforceConcurrentSessionLimit(userId: number, limit: number, keepSessionId: number) {
    const active = await Session.findAll({
      where: { userId, isActive: true },
      order: [['lastActiveAt', 'DESC']],
    });
    if (active.length <= limit) return;

    const keep = new Set<number>([keepSessionId]);
    for (const session of active) {
      if (keep.size >= limit) break;
      keep.add(session.id);
    }

    for (const session of active) {
      if (keep.has(session.id)) continue;
      const anyToken = await RefreshToken.findOne({ where: { sessionId: session.id } });
      if (anyToken) await this.revokeRefreshTokenFamily(anyToken.familyId);
      await this.deactivateSession(session.id);
    }
  }

  async deactivateAllSessionsForUser(userId: number) {
    const sessions = await Session.findAll({ where: { userId, isActive: true } });
    // Revoke every sid in one pipeline before flipping the flags, so no in-flight request can slip
    // through on a token we're about to invalidate.
    await revokeSessionsNow(sessions.map((s) => s.id));
    await Session.update({ isActive: false }, { where: { userId } });
    await RefreshToken.update({ revokedAt: new Date() }, { where: { userId, revokedAt: { [Op.is]: null } } });
    return sessions;
  }

  recordLoginAttempt(email: string, ipAddress: string, success: boolean) {
    return LoginAttempt.create({ email, ipAddress, success });
  }

  async recentFailedAttemptCount(email: string, sinceMinutesAgo: number): Promise<number> {
    return LoginAttempt.count({
      where: {
        email,
        success: false,
        attemptedAt: { [Op.gt]: new Date(Date.now() - sinceMinutesAgo * 60_000) },
      },
    });
  }

  updatePassword(userId: number, passwordHash: string) {
    return User.update({ passwordHash }, { where: { id: userId } });
  }

  findOAuthAccount(provider: OAuthProvider, providerUserId: string) {
    return OAuthAccount.findOne({ where: { provider, providerUserId } });
  }

  createOAuthAccount(params: {
    userId: number;
    provider: OAuthProvider;
    providerUserId: string;
    accessTokenEnc?: string | null;
    refreshTokenEnc?: string | null;
  }) {
    return OAuthAccount.create({
      userId: params.userId,
      provider: params.provider,
      providerUserId: params.providerUserId,
      accessTokenEnc: params.accessTokenEnc ?? null,
      refreshTokenEnc: params.refreshTokenEnc ?? null,
    });
  }
}

export const authRepository = new AuthRepository();
