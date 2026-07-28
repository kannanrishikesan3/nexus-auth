import jwt, { JwtPayload } from 'jsonwebtoken';
import { env } from './env';
import { activeKey, findKeyById } from './signing-keys';

export interface AccessTokenClaims extends JwtPayload {
  sub: string; // user id
  email: string; // lets external resource servers map a Nexus identity to their own user record
  org_id: string | null;
  roles: string[];
  perms: string[];
  perm_version: number;
  sid: string; // session id
}

/**
 * ttlMinutes comes from the acting organization's session policy (see
 * common/utils/session-policy.ts); the env value is only the platform default for users with no
 * organization yet.
 *
 * Every token carries the `kid` of the key that signed it, which is what makes key rotation
 * survivable — see config/signing-keys.ts.
 */
export function signAccessToken(
  claims: Omit<AccessTokenClaims, 'iat' | 'exp' | 'iss' | 'aud'>,
  ttlMinutes: number = env.jwt.accessTtlMin,
): string {
  return jwt.sign(claims, env.jwt.privateKey, {
    algorithm: 'RS256',
    expiresIn: `${ttlMinutes}m`,
    issuer: env.jwt.issuer,
    audience: env.jwt.audience,
    keyid: activeKey.kid,
  });
}

/**
 * Verifies against whichever published key signed the token, so tokens issued before a rotation
 * keep working until they expire naturally.
 *
 * The algorithm is pinned to RS256 and the key is chosen by `kid` from our own keyring — never from
 * anything the token itself supplies beyond that lookup. That closes the classic JWT confusion
 * attacks: `alg: none`, and swapping RS256 for HS256 so the public key doubles as an HMAC secret.
 */
export function verifyAccessToken(token: string): AccessTokenClaims {
  const header = jwt.decode(token, { complete: true })?.header;
  const key = findKeyById(header?.kid);
  if (!key) throw new jwt.JsonWebTokenError('Token was signed with an unrecognized key.');

  return jwt.verify(token, key.publicKey, {
    algorithms: ['RS256'],
    issuer: env.jwt.issuer,
    audience: env.jwt.audience,
  }) as AccessTokenClaims;
}

/** Decoded, unverified — used only for the JWKS/debug tooling, never for authz decisions. */
export function decodeToken(token: string) {
  return jwt.decode(token, { complete: true });
}
