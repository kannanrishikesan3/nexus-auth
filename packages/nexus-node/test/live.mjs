/** Exercises the built @nexus-identity/node SDK against the live Nexus instance. */
import { createNexusClient } from '../dist/index.js';

const EMAIL = 'sdk.probe@nexus.test';
const PASSWORD = 'SdkProbe@2026';

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
};

const nexus = createNexusClient({
  baseUrl: process.env.NEXUS_BASE_URL ?? 'http://localhost:4310/api/v1',
  clientSecret: process.env.NEXUS_CLIENT_SECRET ?? '',
  secureCookies: false,
  refreshCookieName: 'sdk_refresh',
});

console.log('\n=== policy read (org 4: access 1min / refresh 1day / idle 1min) ===');
const policy = await nexus.getPolicy();
check('getPolicy() returns a policy', !!policy);
check('accessTokenTtlMinutes === 1', policy?.session.accessTokenTtlMinutes === 1, String(policy?.session.accessTokenTtlMinutes));
check('idleTimeoutMinutes === 1', policy?.session.idleTimeoutMinutes === 1, String(policy?.session.idleTimeoutMinutes));
check('requireMfaForAdmins === true', policy?.auth.requireMfaForAdmins === true, String(policy?.auth.requireMfaForAdmins));

console.log('\n=== password validation against the tenant policy (min 12, upper/number/symbol) ===');
check('rejects "short"', (await nexus.validatePassword('short')).valid === false);
check('rejects no-symbol', (await nexus.validatePassword('LongEnough123')).valid === false);
check('accepts a compliant password', (await nexus.validatePassword('LongEnough123!')).valid === true);

console.log('\n=== login ===');
check('wrong password => failed (not blocked, not unavailable)', (await nexus.login(EMAIL, 'WrongPass@2026')).status === 'failed');

const outcome = await nexus.login(EMAIL, PASSWORD);
check('correct password => authenticated', outcome.status === 'authenticated', outcome.status + ' ' + (outcome.message ?? ''));
if (outcome.status !== 'authenticated') { console.log(`\n=== ${pass} passed, ${fail} failed ===`); process.exit(1); }

check('returns a refresh token', !!outcome.session.refreshToken);
check('claims carry the sid', !!outcome.claims.sid);
check('claims carry org 4', outcome.claims.orgId === '4', String(outcome.claims.orgId));

console.log('\n=== token verification (RS256 via JWKS, no jose dependency) ===');
check('verifySignature accepts a real token', !!(await nexus.verifySignature(outcome.session.accessToken)));
check('verifyToken (signature + introspection) accepts it', !!(await nexus.verifyToken(outcome.session.accessToken)));
check('rejects a tampered signature', !(await nexus.verifySignature(outcome.session.accessToken.slice(0, -3) + 'AAA')));
check('rejects garbage', !(await nexus.verifySignature('not.a.token')));

console.log('\n=== refresh rotation ===');
const renewed = await nexus.refresh(outcome.session.refreshToken);
check('refresh returns a new session', !!renewed);
// Not asserting the token STRING changed: iat/exp have second granularity, so a refresh inside the
// same second legitimately re-signs to identical bytes. What matters is that it verifies.
check('the renewed access token verifies', !!(await nexus.verifySignature(renewed.accessToken)));
check('the refresh token rotated', renewed?.refreshToken !== outcome.session.refreshToken);
check('replaying the OLD refresh token is refused (reuse detection)', (await nexus.refresh(outcome.session.refreshToken)) === null);

console.log('\n=== revocation is seen through introspection ===');
check('renewed token is active before revoke', await nexus.isActive(renewed.accessToken));
await nexus.revokeSession(renewed.accessToken);
// The positive introspection result above is cached for introspectCacheMs (10s by default) — that
// bounded staleness is the documented trade-off, so wait it out rather than assert it away.
await new Promise((r) => setTimeout(r, 11_000));
check('revoked token is rejected once the introspection cache lapses', !(await nexus.verifyToken(renewed.accessToken)));

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
