import { publishedKeys } from '@config/signing-keys';

/**
 * Exposed at GET /.well-known/jwks.json so resource servers can verify access tokens locally.
 *
 * Publishes the active signing key AND any retired keys still inside their wind-down window, which
 * is what lets a key be rotated without invalidating tokens already in flight. Clients match on
 * `kid`; see config/signing-keys.ts for the rotation procedure.
 */
export function getJwks() {
  return { keys: publishedKeys().map((key) => key.jwk) };
}
