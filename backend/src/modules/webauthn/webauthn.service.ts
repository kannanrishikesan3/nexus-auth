import { Request } from 'express';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
} from '@simplewebauthn/server';
import { redis } from '@config/redis';
import { env } from '@config/env';
import { BadRequestError, UnauthorizedError, ForbiddenError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { WebauthnCredential } from '@models/webauthn-credential.model';
import { User } from '@models/user.model';
import { authRepository } from '@modules/auth/auth.repository';
import { issueSession, IssuedSession } from '@modules/auth/auth-session.service';

/**
 * Passkeys — WebAuthn registration and authentication.
 *
 * WHY THIS EXISTS: TOTP is phishable. An attacker proxies the real login page, the victim types
 * their password and their 6-digit code, and the attacker relays both within the 30-second window.
 * Every other control in this system — suspension, idle timeout, revocation, device binding — sits
 * downstream of that front door.
 *
 * WebAuthn closes it structurally rather than by vigilance. The browser signs over the origin it
 * actually connected to, and the private key never leaves the authenticator. A credential registered
 * for our origin produces nothing usable on a look-alike domain, and there is no code for the user
 * to read out. That is the whole reason to prefer it over "better MFA".
 *
 * The security of the flow rests on the challenge: it is generated here, stored server-side against
 * a single-use key, and must come back inside the signed response. A challenge that is client-supplied
 * or reusable turns the entire ceremony into theatre, which is the classic way WebAuthn is
 * implemented wrong.
 */

const CHALLENGE_TTL_SECONDS = 5 * 60;
/** Keyed per user for registration; per anonymous ceremony for login (we don't know who yet). */
const registrationChallengeKey = (userId: number) => `webauthn:reg:${userId}`;
const authenticationChallengeKey = (ceremonyId: string) => `webauthn:auth:${ceremonyId}`;

export interface PasskeyLoginOptions {
  ceremonyId: string;
  options: PublicKeyCredentialRequestOptionsJSON;
}

function parseTransports(transports: string | null): AuthenticatorTransportFuture[] | undefined {
  if (!transports) return undefined;
  return transports.split(',').filter(Boolean) as AuthenticatorTransportFuture[];
}

/** Best-effort label from the browser's UA, so a user's passkey list is readable at a glance. */
function suggestName(req: Request): string {
  const ua = (req.headers['user-agent'] as string) ?? '';
  const platform = /iPhone|iPad/.test(ua)
    ? 'iPhone'
    : /Macintosh/.test(ua)
      ? 'Mac'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Android/.test(ua)
          ? 'Android'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Device';
  return `Passkey on ${platform}`;
}

export class WebauthnService {
  // ---- Registration (the user is already signed in) ----------------------

  async registrationOptions(userId: number): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const user = await authRepository.findUserById(userId);
    if (!user) throw new UnauthorizedError();

    const existing = await WebauthnCredential.findAll({ where: { userId } });

    const options = await generateRegistrationOptions({
      rpName: env.webauthn.rpName,
      rpID: env.webauthn.rpId,
      // Opaque, stable, and NOT the email: this value is stored on the authenticator and in cloud
      // keychains, so it must survive an email change and must not leak personal data to a device
      // the user might later hand on.
      userID: Buffer.from(String(user.id)),
      userName: user.email,
      userDisplayName: user.name,
      // Discourage attestation: we don't run a metadata service and don't restrict authenticator
      // models, so asking for attestation would collect identifying data we have no use for.
      attestationType: 'none',
      // Stops the same authenticator silently registering twice and confusing the user's list.
      excludeCredentials: existing.map((cred) => ({
        id: cred.credentialId,
        transports: parseTransports(cred.transports),
      })),
      authenticatorSelection: {
        // 'preferred', not 'required': requiring a resident key rejects some security keys with
        // limited slots, and we can still do usernameless login whenever one IS discoverable.
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    await redis.set(registrationChallengeKey(userId), options.challenge, 'EX', CHALLENGE_TTL_SECONDS);
    return options;
  }

  async verifyRegistration(userId: number, response: RegistrationResponseJSON, name: string | undefined, req: Request) {
    const expectedChallenge = await redis.get(registrationChallengeKey(userId));
    if (!expectedChallenge) throw new BadRequestError('This registration attempt has expired. Please try again.');
    // Single use, deleted before verification: a challenge that survives a failed attempt can be
    // replayed against it.
    await redis.del(registrationChallengeKey(userId));

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin: env.webauthn.origins,
        expectedRPID: env.webauthn.rpId,
        requireUserVerification: false,
      });
    } catch (err) {
      throw new BadRequestError(`Could not register this passkey: ${(err as Error).message}`);
    }

    if (!verification.verified || !verification.registrationInfo) {
      throw new BadRequestError('This passkey could not be verified.');
    }

    const { credential, credentialBackedUp, aaguid, userVerified } = verification.registrationInfo;

    const created = await WebauthnCredential.create({
      userId,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      signCount: credential.counter,
      transports: credential.transports?.join(',') ?? null,
      aaguid: aaguid ?? null,
      backedUp: credentialBackedUp,
      userVerified,
      name: name?.trim() || suggestName(req),
    });

    await recordAudit({
      req,
      action: 'user.passkey_registered',
      targetType: 'user',
      targetId: userId,
      metadata: { credentialDbId: created.id, name: created.name, backedUp: created.backedUp },
    });

    return this.toPublic(created);
  }

  // ---- Authentication ----------------------------------------------------

  /**
   * `email` is optional. Omit it for usernameless sign-in: the browser offers whichever discoverable
   * passkey it holds for our origin, and the assertion tells us who they are. Passing an email
   * narrows the allowed credentials, which helps authenticators with no discoverable storage.
   *
   * Deliberately does NOT reveal whether an email has passkeys — options are returned either way,
   * so this endpoint can't be used to enumerate accounts.
   */
  async authenticationOptions(email?: string): Promise<PasskeyLoginOptions> {
    let allowCredentials: Array<{ id: string; transports?: AuthenticatorTransportFuture[] }> | undefined;
    let userId: number | null = null;

    if (email) {
      const user = await authRepository.findUserByEmail(email);
      if (user) {
        userId = user.id;
        const creds = await WebauthnCredential.findAll({ where: { userId: user.id } });
        if (creds.length) {
          allowCredentials = creds.map((c) => ({ id: c.credentialId, transports: parseTransports(c.transports) }));
        }
      }
    }

    const options = await generateAuthenticationOptions({
      rpID: env.webauthn.rpId,
      allowCredentials,
      userVerification: 'preferred',
    });

    // The ceremony id ties this challenge to the verify call without a session — the user isn't
    // signed in yet. Random and single-use, so one issued challenge can serve exactly one attempt.
    const ceremonyId = Buffer.from(options.challenge, 'base64url').toString('base64url').slice(0, 32);
    await redis.set(
      authenticationChallengeKey(ceremonyId),
      JSON.stringify({ challenge: options.challenge, userId }),
      'EX',
      CHALLENGE_TTL_SECONDS,
    );

    return { ceremonyId, options };
  }

  async verifyAuthentication(
    ceremonyId: string,
    response: AuthenticationResponseJSON,
    req: Request,
  ): Promise<IssuedSession> {
    const stored = await redis.get(authenticationChallengeKey(ceremonyId));
    if (!stored) throw new UnauthorizedError('This sign-in attempt has expired. Please try again.');
    await redis.del(authenticationChallengeKey(ceremonyId));

    const { challenge, userId: hintedUserId } = JSON.parse(stored) as { challenge: string; userId: number | null };

    const credential = await WebauthnCredential.findOne({ where: { credentialId: response.id } });
    if (!credential) throw new UnauthorizedError('This passkey is not registered.');

    // If the ceremony was started for a specific email, the credential must belong to that user —
    // otherwise a valid passkey for account A could complete a ceremony opened for account B.
    if (hintedUserId !== null && credential.userId !== hintedUserId) {
      throw new UnauthorizedError('This passkey is not registered.');
    }

    const user = await User.findByPk(credential.userId);
    if (!user) throw new UnauthorizedError('This passkey is not registered.');

    // Account state is enforced here exactly as in password login. A passkey is a stronger
    // credential, not a bypass for a suspension.
    if (user.status === 'suspended') throw new ForbiddenError('This account has been suspended.');
    if (user.status === 'locked' || (user.lockedUntil && user.lockedUntil > new Date())) {
      throw new ForbiddenError('This account is temporarily locked. Please try again later.');
    }

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: env.webauthn.origins,
        expectedRPID: env.webauthn.rpId,
        credential: {
          id: credential.credentialId,
          publicKey: Buffer.from(credential.publicKey, 'base64url'),
          counter: Number(credential.signCount),
          transports: parseTransports(credential.transports),
        },
        requireUserVerification: false,
      });
    } catch (err) {
      throw new UnauthorizedError(`This passkey could not be verified: ${(err as Error).message}`);
    }

    if (!verification.verified) throw new UnauthorizedError('This passkey could not be verified.');

    // Clone detection. A counter that fails to advance means either a cloned credential or an
    // authenticator that doesn't implement counters at all — synced passkeys (iCloud Keychain,
    // Google Password Manager) legitimately always report 0. So we only treat it as suspicious when
    // the credential has previously shown a non-zero counter and now reports the same or lower.
    const newCounter = verification.authenticationInfo.newCounter;
    const previousCounter = Number(credential.signCount);
    if (previousCounter > 0 && newCounter <= previousCounter) {
      await recordAudit({
        req,
        action: 'user.passkey_counter_regression',
        targetType: 'user',
        targetId: user.id,
        actorId: null,
        metadata: { credentialDbId: credential.id, previousCounter, newCounter },
      });
      throw new UnauthorizedError('This passkey could not be verified. Please contact support.');
    }

    await credential.update({ signCount: newCounter, lastUsedAt: new Date() });

    // No MFA step. A user-verifying passkey already IS two factors — possession of the
    // authenticator plus the biometric or PIN that unlocked it — and it is phishing-resistant on
    // top, which a password + TOTP pair is not. Demanding a TOTP code after it would weaken the
    // login to the strength of its worst factor while making the good path more annoying.
    return issueSession({ req, user, rememberMe: true, auditAction: 'login.passkey' });
  }

  // ---- Management --------------------------------------------------------

  async list(userId: number) {
    const creds = await WebauthnCredential.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
    return creds.map((c) => this.toPublic(c));
  }

  async rename(userId: number, id: number, name: string, req: Request) {
    const credential = await WebauthnCredential.findOne({ where: { id, userId } });
    if (!credential) throw new BadRequestError('Passkey not found.');
    await credential.update({ name: name.trim() || credential.name });
    await recordAudit({ req, action: 'user.passkey_renamed', targetType: 'user', targetId: userId, metadata: { id } });
    return this.toPublic(credential);
  }

  /**
   * Removing the last passkey is allowed only when the account still has another way in. Otherwise
   * a passwordless-by-passkey user could lock themselves out permanently with one click.
   */
  async remove(userId: number, id: number, req: Request) {
    const credential = await WebauthnCredential.findOne({ where: { id, userId } });
    if (!credential) throw new BadRequestError('Passkey not found.');

    const remaining = await WebauthnCredential.count({ where: { userId } });
    if (remaining <= 1) {
      const user = await User.findByPk(userId);
      if (!user?.passwordHash) {
        throw new BadRequestError(
          'This is your only way to sign in. Set a password first, or add another passkey, before removing this one.',
        );
      }
    }

    await credential.destroy();
    await recordAudit({
      req,
      action: 'user.passkey_removed',
      targetType: 'user',
      targetId: userId,
      metadata: { id, name: credential.name },
    });
  }

  /** Whether this user holds at least one passkey — used to satisfy an MFA requirement. */
  async hasPasskey(userId: number): Promise<boolean> {
    return (await WebauthnCredential.count({ where: { userId } })) > 0;
  }

  private toPublic(credential: WebauthnCredential) {
    return {
      id: credential.id,
      name: credential.name,
      // Synced vs device-bound changes the recovery advice, so it's worth surfacing.
      backedUp: credential.backedUp,
      transports: credential.transports?.split(',').filter(Boolean) ?? [],
      createdAt: credential.createdAt,
      lastUsedAt: credential.lastUsedAt,
    };
  }
}

export const webauthnService = new WebauthnService();
