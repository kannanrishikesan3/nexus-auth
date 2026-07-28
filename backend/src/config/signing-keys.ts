import { createHash, createPublicKey, KeyObject } from 'crypto';
import { env } from './env';

/**
 * The signing keyring, and the rotation story that goes with it.
 *
 * There used to be exactly one key published under a hardcoded `kid`. That works right up until the
 * key needs replacing — and then there is no way to replace it without invalidating every token in
 * flight, because a resource server that has cached the old JWKS has no way to learn about a
 * successor. A single un-rotatable key means a suspected compromise forces a hard cutover: every
 * user signed out, every integration broken, in the middle of an incident.
 *
 * So: one ACTIVE key that signs, plus any number of RETIRED keys that still verify. Rotation is
 * then a two-step with no downtime:
 *
 *   1. Generate a new pair. Set JWT_PRIVATE_KEY / JWT_PUBLIC_KEY to it, and move the outgoing
 *      public key into JWT_RETIRED_PUBLIC_KEYS. Deploy. New tokens are signed with the new key;
 *      tokens already out there still verify against the retired one.
 *   2. Once the longest access-token TTL has elapsed, drop the retired key from the env. Deploy.
 *
 * `kid` is the JWK thumbprint (RFC 7638) rather than a name, so it is derived from the key material
 * itself. Two different keys can never collide on a kid, and a kid can never silently point at
 * different material after a rotation — which is the failure the hardcoded 'nexus-identity-1' was
 * one careless deploy away from.
 */

export interface SigningKey {
  kid: string;
  publicKey: KeyObject;
  /** JWKS representation, ready to publish. */
  jwk: Record<string, unknown>;
}

/**
 * RFC 7638 JWK thumbprint. Only the required members, lexicographic order, no whitespace — the spec
 * is precise about this because every implementation must derive the same value.
 */
function thumbprint(jwk: Record<string, string>): string {
  const required =
    jwk.kty === 'RSA'
      ? { e: jwk.e, kty: jwk.kty, n: jwk.n }
      : jwk.kty === 'EC'
        ? { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y }
        : { crv: jwk.crv, kty: jwk.kty, x: jwk.x };
  return createHash('sha256').update(JSON.stringify(required)).digest('base64url');
}

function toSigningKey(pem: string): SigningKey {
  const publicKey = createPublicKey(pem);
  const jwk = publicKey.export({ format: 'jwk' }) as Record<string, string>;
  const kid = thumbprint(jwk);
  return { kid, publicKey, jwk: { ...jwk, use: 'sig', alg: 'RS256', kid } };
}

function parseRetired(): SigningKey[] {
  const raw = env.jwt.retiredPublicKeys;
  if (!raw.trim()) return [];
  // Comma-separated PEMs is awkward (PEMs contain newlines but no commas), so that is what we split
  // on. Keeps the env var a single line, which every deploy target handles.
  return raw
    .split(',')
    .map((pem) => pem.trim())
    .filter(Boolean)
    .map(toSigningKey);
}

/** The key that signs new tokens. */
export const activeKey: SigningKey = toSigningKey(env.jwt.publicKey);

/** Keys that no longer sign but must still verify until the last token they signed has expired. */
export const retiredKeys: SigningKey[] = parseRetired();

const byKid = new Map<string, SigningKey>([activeKey, ...retiredKeys].map((k) => [k.kid, k]));

/** Resolves the verification key for a token's `kid`. */
export function findKeyById(kid: string | undefined): SigningKey | undefined {
  // A token with no kid can only have come from the active key — tokens we sign always carry one,
  // so this is the compatibility path for anything issued before kids were published.
  if (!kid) return activeKey;
  return byKid.get(kid);
}

/** Every key a client should trust, active first. Published at /.well-known/jwks.json. */
export function publishedKeys(): SigningKey[] {
  return [activeKey, ...retiredKeys];
}
