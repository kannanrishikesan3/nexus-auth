#!/usr/bin/env node
/**
 * End-to-end passkey test with a real software authenticator.
 *
 * Implements just enough of WebAuthn client-side to produce genuine ES256 assertions: a P-256
 * keypair, a COSE-encoded public key, authenticator data with the RP ID hash and counter, and a
 * signature over authData || clientDataHash. So the server's verification is exercised for real
 * rather than mocked — including the parts that matter, which are the ones tested at the bottom:
 * a wrong origin, a replayed challenge, and a counter that goes backwards.
 */
const { generateKeyPairSync, createSign, createHash, randomBytes } = require('node:crypto');

const NEXUS = process.env.NEXUS_BASE_URL || 'http://localhost:4310/api/v1';
const ORIGIN = process.env.WEBAUTHN_ORIGIN || 'http://localhost:4200';
const RP_ID = process.env.WEBAUTHN_RP_ID || 'localhost';
const EMAIL = process.env.PROBE_EMAIL || 'sdk.probe@nexus.test';
const PASSWORD = process.env.PROBE_PASSWORD || 'SdkProbe@2026';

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

const b64u = (buf) => Buffer.from(buf).toString('base64url');

// ---------------------------------------------------------------------------
// A minimal software authenticator
// ---------------------------------------------------------------------------
class SoftAuthenticator {
  constructor() {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    this.privateKey = privateKey;
    this.publicKey = publicKey;
    this.credentialId = randomBytes(32);
    this.counter = 0;
  }

  /** COSE_Key for ES256: kty EC2(2), alg -7, crv P-256(1), x, y. */
  cosePublicKey() {
    const jwk = this.publicKey.export({ format: 'jwk' });
    const x = Buffer.from(jwk.x, 'base64url');
    const y = Buffer.from(jwk.y, 'base64url');
    return Buffer.concat([
      Buffer.from([0xa5]), // map(5)
      Buffer.from([0x01, 0x02]), // 1 (kty): 2 (EC2)
      Buffer.from([0x03, 0x26]), // 3 (alg): -7 (ES256)
      Buffer.from([0x20, 0x01]), // -1 (crv): 1 (P-256)
      Buffer.from([0x21, 0x58, 0x20]), // -2 (x): bytes(32)
      x,
      Buffer.from([0x22, 0x58, 0x20]), // -3 (y): bytes(32)
      y,
    ]);
  }

  authData({ includeAttestedCredential, rpId, flags }) {
    const rpIdHash = createHash('sha256').update(rpId).digest();
    const counterBuf = Buffer.alloc(4);
    counterBuf.writeUInt32BE(this.counter, 0);
    const parts = [rpIdHash, Buffer.from([flags]), counterBuf];

    if (includeAttestedCredential) {
      const aaguid = Buffer.alloc(16); // all-zero: "no attestation", which is what we ask for
      const idLen = Buffer.alloc(2);
      idLen.writeUInt16BE(this.credentialId.length, 0);
      parts.push(aaguid, idLen, this.credentialId, this.cosePublicKey());
    }
    return Buffer.concat(parts);
  }

  clientDataJSON(type, challenge, origin) {
    return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  }

  /** attestationObject = CBOR{ fmt: "none", attStmt: {}, authData }. Hand-encoded. */
  attestationObject(authData) {
    const lenPrefix = (n) =>
      n < 24
        ? Buffer.from([0x40 + n])
        : n < 256
          ? Buffer.from([0x58, n])
          : Buffer.concat([Buffer.from([0x59]), (() => { const b = Buffer.alloc(2); b.writeUInt16BE(n, 0); return b; })()]);
    return Buffer.concat([
      Buffer.from([0xa3]), // map(3)
      Buffer.from([0x63]), Buffer.from('fmt'), Buffer.from([0x64]), Buffer.from('none'),
      Buffer.from([0x67]), Buffer.from('attStmt'), Buffer.from([0xa0]), // empty map
      Buffer.from([0x68]), Buffer.from('authData'), lenPrefix(authData.length), authData,
    ]);
  }

  register(challenge, origin = ORIGIN, rpId = RP_ID) {
    // flags: UP(0x01) | UV(0x04) | AT(0x40) — user present, user verified, attested credential data
    const authData = this.authData({ includeAttestedCredential: true, rpId, flags: 0x45 });
    const clientDataJSON = this.clientDataJSON('webauthn.create', challenge, origin);
    return {
      id: b64u(this.credentialId),
      rawId: b64u(this.credentialId),
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64u(clientDataJSON),
        attestationObject: b64u(this.attestationObject(authData)),
        transports: ['internal'],
      },
    };
  }

  authenticate(challenge, { origin = ORIGIN, rpId = RP_ID, bumpCounter = true } = {}) {
    if (bumpCounter) this.counter += 1;
    const authData = this.authData({ includeAttestedCredential: false, rpId, flags: 0x05 }); // UP|UV
    const clientDataJSON = this.clientDataJSON('webauthn.get', challenge, origin);
    const clientDataHash = createHash('sha256').update(clientDataJSON).digest();

    const signer = createSign('SHA256');
    signer.update(Buffer.concat([authData, clientDataHash]));
    const signature = signer.sign(this.privateKey); // DER-encoded, which is what WebAuthn expects

    return {
      id: b64u(this.credentialId),
      rawId: b64u(this.credentialId),
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64u(clientDataJSON),
        authenticatorData: b64u(authData),
        signature: b64u(signature),
        userHandle: null,
      },
    };
  }
}

const post = (path, body, token) =>
  fetch(`${NEXUS}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });

(async () => {
  console.log('\n=== Sign in with a password to register a passkey ===');
  const loginRes = await post('/auth/login', { email: EMAIL, password: PASSWORD, rememberMe: false });
  const loginBody = await loginRes.json();
  check('password login succeeds', loginRes.status === 200, `status ${loginRes.status}`);
  if (loginRes.status !== 200) {
    console.log(`\n=== ${pass} passed, ${fail} failed ===`);
    process.exit(1);
  }
  const accessToken = loginBody.accessToken;

  console.log('\n=== Register a passkey ===');
  const optRes = await post('/me/passkeys/register/options', {}, accessToken);
  const opts = await optRes.json();
  check('registration options issued', optRes.status === 200, `status ${optRes.status} ${JSON.stringify(opts).slice(0, 150)}`);
  check('rp.id is the configured RP ID', opts.rp?.id === RP_ID, String(opts.rp?.id));
  check('a challenge was issued', !!opts.challenge);
  check('userID is not the email (no PII on the authenticator)', !JSON.stringify(opts.user?.id ?? '').includes('@'));

  const authenticator = new SoftAuthenticator();
  const regRes = await post(
    '/me/passkeys/register/verify',
    { response: authenticator.register(opts.challenge), name: 'Test Authenticator' },
    accessToken,
  );
  const regBody = await regRes.json();
  check('passkey registered', regRes.status === 201, `status ${regRes.status} ${JSON.stringify(regBody).slice(0, 200)}`);
  check('it is named as asked', regBody.name === 'Test Authenticator', regBody.name);

  const listRes = await fetch(`${NEXUS}/me/passkeys`, { headers: { Authorization: `Bearer ${accessToken}` } });
  const list = await listRes.json();
  check('it appears in the list', (list.data ?? []).some((p) => p.id === regBody.id));

  console.log('\n=== Replaying the registration challenge must fail ===');
  const replayReg = await post(
    '/me/passkeys/register/verify',
    { response: new SoftAuthenticator().register(opts.challenge) },
    accessToken,
  );
  check('a used registration challenge is refused', replayReg.status === 400, `status ${replayReg.status}`);

  console.log('\n=== Sign in with the passkey (no password) ===');
  const authOptRes = await post('/auth/passkey/options', { email: EMAIL });
  const authOpts = await authOptRes.json();
  check('authentication options issued', authOptRes.status === 200, `status ${authOptRes.status}`);
  check('ceremonyId returned', !!authOpts.ceremonyId);
  check('our credential is allowed', (authOpts.options?.allowCredentials ?? []).some((c) => c.id === b64u(authenticator.credentialId)));

  const verifyRes = await post('/auth/passkey/verify', {
    ceremonyId: authOpts.ceremonyId,
    response: authenticator.authenticate(authOpts.options.challenge),
  });
  const verifyBody = await verifyRes.json();
  check('passkey sign-in succeeds', verifyRes.status === 200, `status ${verifyRes.status} ${JSON.stringify(verifyBody).slice(0, 200)}`);
  check('a real session is issued', typeof verifyBody.accessToken === 'string' && verifyBody.accessToken.split('.').length === 3);
  check('the session belongs to the right user', verifyBody.user?.email === EMAIL, String(verifyBody.user?.email));

  console.log('\n=== The attacks this is supposed to stop ===');

  // Phishing: a look-alike origin. This is the single property TOTP does not have.
  const phishOpts = await (await post('/auth/passkey/options', { email: EMAIL })).json();
  const phished = await post('/auth/passkey/verify', {
    ceremonyId: phishOpts.ceremonyId,
    response: authenticator.authenticate(phishOpts.options.challenge, { origin: 'http://localhost:4201' }),
  });
  check('an assertion signed for a DIFFERENT origin is refused', phished.status === 401, `status ${phished.status}`);

  // Wrong RP ID — a credential must not work for another relying party.
  const rpOpts = await (await post('/auth/passkey/options', { email: EMAIL })).json();
  const wrongRp = await post('/auth/passkey/verify', {
    ceremonyId: rpOpts.ceremonyId,
    response: authenticator.authenticate(rpOpts.options.challenge, { rpId: 'evil.example' }),
  });
  check('an assertion for a different RP ID is refused', wrongRp.status === 401, `status ${wrongRp.status}`);

  // Replayed assertion: the ceremony is single-use, so a captured response cannot be resent.
  const replayOpts = await (await post('/auth/passkey/options', { email: EMAIL })).json();
  const assertion = authenticator.authenticate(replayOpts.options.challenge);
  const first = await post('/auth/passkey/verify', { ceremonyId: replayOpts.ceremonyId, response: assertion });
  check('fresh assertion accepted', first.status === 200, `status ${first.status}`);
  const replayed = await post('/auth/passkey/verify', { ceremonyId: replayOpts.ceremonyId, response: assertion });
  check('replaying the same assertion is refused', replayed.status === 401, `status ${replayed.status}`);

  // Cloned credential: a counter that fails to advance.
  const cloneOpts = await (await post('/auth/passkey/options', { email: EMAIL })).json();
  const cloned = await post('/auth/passkey/verify', {
    ceremonyId: cloneOpts.ceremonyId,
    response: authenticator.authenticate(cloneOpts.options.challenge, { bumpCounter: false }),
  });
  check('a non-advancing signature counter is refused (clone detection)', cloned.status === 401, `status ${cloned.status}`);

  // A tampered signature.
  const tamperOpts = await (await post('/auth/passkey/options', { email: EMAIL })).json();
  const bad = authenticator.authenticate(tamperOpts.options.challenge);
  bad.response.signature = b64u(Buffer.concat([Buffer.from(bad.response.signature, 'base64url').subarray(0, -1), Buffer.from([0x00])]));
  const tampered = await post('/auth/passkey/verify', { ceremonyId: tamperOpts.ceremonyId, response: bad });
  check('a tampered signature is refused', tampered.status === 401, `status ${tampered.status}`);

  console.log('\n=== A passkey satisfies "Require MFA for admin roles" ===');
  const me = await (await fetch(`${NEXUS}/me`, { headers: { Authorization: `Bearer ${verifyBody.accessToken}` } })).json();
  check('mfaEnrollmentRequired is false now a passkey exists', me.mfaEnrollmentRequired === false, String(me.mfaEnrollmentRequired));

  console.log('\n=== Cannot remove your only way in ===');
  const del = await fetch(`${NEXUS}/me/passkeys/${regBody.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${verifyBody.accessToken}` },
  });
  // This account HAS a password, so removal is allowed — the guard only bites for passkey-only users.
  check('removal allowed because a password still exists', del.status === 204, `status ${del.status}`);

  console.log(`\n=== ${pass} passed, ${fail} failed ===`);
  process.exit(fail ? 1 : 0);
})();
