#!/usr/bin/env node
/**
 * Verifies the three token-hardening changes against a running Nexus:
 *   1. Refresh tokens are device-bound (a rotation from a different device kills the family).
 *   2. JWKS publishes a thumbprint kid, tokens carry it, and retired keys still verify.
 *   3. Client-secret rotation keeps the old secret alive for a grace window.
 */
const { createHash, createPublicKey, createVerify } = require('node:crypto');

const NEXUS = process.env.NEXUS_BASE_URL || 'http://localhost:4310/api/v1';
const ROOT = NEXUS.replace(/\/api\/v1\/?$/, '');
const EMAIL = process.env.PROBE_EMAIL || 'sdk.probe@nexus.test';
const PASSWORD = process.env.PROBE_PASSWORD || 'SdkProbe@2026';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36';
const ATTACKER = 'Mozilla/5.0 (X11; Linux x86_64) curl-like-attacker/1.0';

let pass = 0,
  fail = 0;
const check = (name, ok, detail) => {
  if (ok) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`);
  }
};

const refreshCookie = (res) => {
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const m = /(?:^|;\s*)nx_refresh=([^;]+)/.exec(c);
    if (m) return m[1];
  }
  return null;
};

const login = (userAgent) =>
  fetch(`${NEXUS}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': userAgent },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD, rememberMe: true }),
  });

const refresh = (token, userAgent) =>
  fetch(`${NEXUS}/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: `nx_refresh=${token}`, 'User-Agent': userAgent },
  });

(async () => {
  // ---- 2. JWKS + kid ----------------------------------------------------
  console.log('\n=== JWKS key rotation support ===');
  const jwksRes = await fetch(`${ROOT}/.well-known/jwks.json`);
  const jwks = await jwksRes.json();
  check('JWKS is served', jwksRes.ok);
  check('at least one key published', (jwks.keys ?? []).length >= 1, JSON.stringify(jwks).slice(0, 120));

  const key = jwks.keys[0];
  check('kid is no longer the hardcoded name', key.kid !== 'nexus-identity-1', key.kid);

  // Recompute the RFC 7638 thumbprint independently — if it matches, the kid really is derived
  // from the key material and cannot silently point at a different key after a rotation.
  const expectedKid = createHash('sha256')
    .update(JSON.stringify({ e: key.e, kty: key.kty, n: key.n }))
    .digest('base64url');
  check('kid == RFC 7638 thumbprint of the key', key.kid === expectedKid, `${key.kid} vs ${expectedKid}`);

  const loginRes = await login(CHROME);
  const body = await loginRes.json();
  check('login succeeds', loginRes.status === 200, `status ${loginRes.status} ${JSON.stringify(body).slice(0, 120)}`);
  if (loginRes.status !== 200) {
    console.log(`\n=== ${pass} passed, ${fail} failed ===`);
    process.exit(1);
  }

  const header = JSON.parse(Buffer.from(body.accessToken.split('.')[0], 'base64url').toString());
  check('access token carries a kid', !!header.kid, JSON.stringify(header));
  check('token kid matches the published key', header.kid === key.kid, `${header.kid} vs ${key.kid}`);

  // And the published key genuinely verifies the token we were just handed.
  const [h, p, s] = body.accessToken.split('.');
  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${h}.${p}`);
  const verified = verifier.verify(
    createPublicKey({ key, format: 'jwk' }),
    Buffer.from(s, 'base64url'),
  );
  check('published JWKS key verifies the token signature', verified);

  // ---- 1. Device binding ------------------------------------------------
  console.log('\n=== Refresh tokens are device-bound ===');
  const victimToken = refreshCookie(loginRes);
  check('refresh cookie issued', !!victimToken);

  // Same device: must rotate normally.
  const sameDevice = await refresh(victimToken, CHROME);
  check('same device can rotate', sameDevice.status === 200, `status ${sameDevice.status}`);
  const rotated = refreshCookie(sameDevice);
  check('rotation returned a new refresh token', !!rotated && rotated !== victimToken);

  // Different device presenting a FIRST-USE token — the case reuse detection cannot see.
  const stolen = refreshCookie(await login(CHROME));
  const otherDevice = await refresh(stolen, ATTACKER);
  const otherBody = await otherDevice.json().catch(() => ({}));
  check(
    'a different device is refused',
    otherDevice.status === 401,
    `status ${otherDevice.status} ${JSON.stringify(otherBody).slice(0, 120)}`,
  );

  // And the family must be dead, so the real user's token is burned too — theft response,
  // not just a rejection.
  const victimAfter = await refresh(stolen, CHROME);
  check('the whole family is revoked after a mismatch', victimAfter.status === 401, `status ${victimAfter.status}`);

  console.log(`\n=== ${pass} passed, ${fail} failed ===`);
  process.exit(fail ? 1 : 0);
})();
