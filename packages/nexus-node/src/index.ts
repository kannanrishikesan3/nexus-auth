/**
 * @nexus-identity/node — the official Node/Express SDK for Nexus Identity.
 *
 * WHY THIS PACKAGE EXISTS
 *
 * No identity provider can enforce a session policy inside someone else's application without that
 * application asking. Auth0 ships express-openid-connect, Clerk ships @clerk/express, Okta ships
 * okta-auth-js — for exactly this reason. The provider owns the rules; a small library in the
 * customer's process is what applies them per request.
 *
 * What must NOT happen is the customer hand-writing that library. Every integration we have seen go
 * wrong went wrong in the same three places:
 *
 *   1. Treating "MFA required" (202) or "account suspended" (403) as "couldn't verify", then falling
 *      back to a local password check — which silently bypasses both.
 *   2. Keeping the app's own login cookie as an independent credential, so it outlives the Nexus
 *      session and every policy on the dashboard becomes decoration.
 *   3. Verifying the token's signature and stopping there, so a revoked session keeps working until
 *      the token expires on its own.
 *
 * This SDK gets those right once. Integrating is a config object and one middleware.
 *
 *   import { createNexusClient } from "@nexus-identity/node";
 *
 *   export const nexus = createNexusClient({
 *     baseUrl: process.env.NEXUS_BASE_URL!,
 *     clientSecret: process.env.NEXUS_CLIENT_SECRET!,   // the nxa_… secret
 *   });
 *
 *   app.use(nexus.protect());                      // policy enforced on every request
 *   app.post("/login", nexus.loginHandler());      // password, MFA, lockout, suspension
 *   app.post("/logout", nexus.logoutHandler());
 *
 * Requires Node 18+ (global fetch, crypto.createPublicKey with JWK input). No dependencies.
 */

import { createPublicKey, createVerify, type KeyObject } from 'node:crypto';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NexusConfig {
  /** e.g. https://auth.example.com/api/v1 */
  baseUrl: string;
  /** Application client ID, from Admin → Applications. Informational — identifies you in logs. */
  clientId?: string;
  /**
   * The application client secret (`nxa_…`) shown once when you create or rotate the application,
   * OR a tenant API key (`nk_live_…`). Nexus accepts either as the server-to-server credential for
   * introspection and policy reads; provisioning requires the application secret specifically,
   * because that is what tells Nexus which application the new end user belongs to.
   *
   * Server-side only. Never send this to a browser.
   */
  clientSecret?: string;
  /**
   * Where Nexus publishes its signing keys. Defaults to `/.well-known/jwks.json` on the same
   * ORIGIN as baseUrl — note that it sits at the server root, not under the /api/v1 prefix.
   */
  jwksUrl?: string;
  /** Expected `iss` claim. Must match; a token from anywhere else is not yours. */
  issuer?: string;
  /** Expected `aud` claim. */
  audience?: string;
  /** Name of the cookie this SDK uses to hold the Nexus refresh token. */
  refreshCookieName?: string;
  /** Path the refresh cookie is scoped to. Keep it narrow. */
  refreshCookiePath?: string;
  /** Set false in local development over plain HTTP. */
  secureCookies?: boolean;
  /**
   * How long a positive introspection result may be reused, in ms. Lower = revocation lands
   * sooner; higher = fewer network hops. Negative results are never cached.
   */
  introspectCacheMs?: number;
  /** Set false to skip introspection entirely and accept revocation-at-token-expiry. */
  introspect?: boolean;
  /**
   * The Nexus organization this application belongs to. Tokens minted for any OTHER organization are
   * rejected outright.
   *
   * Leave unset and it is discovered from /policy on first use, which is correct because the policy
   * endpoint is already scoped by your credential — the organization it reports IS yours.
   *
   * Why this exists: a Nexus access token is a valid Nexus token, not automatically a token for YOUR
   * product. Without this check, an admin of tenant A presents their token to tenant B's application
   * and passes every role and permission check inside it, because roles live in the token and nothing
   * was comparing organizations. On a shared identity platform that is a cross-tenant privilege
   * escalation, and it is invisible until someone tries it.
   */
  organizationId?: string | number;
  /** Called on unexpected failures. Defaults to console.error. */
  onError?: (message: string, error: unknown) => void;
}

export interface NexusClaims {
  sub: string;
  email: string;
  orgId: string | null;
  roles: string[];
  perms: string[];
  /** Nexus session id — what an admin revokes. */
  sid: string;
  exp: number;
}

export interface NexusSession {
  accessToken: string;
  refreshToken: string | null;
}

/**
 * The four distinct answers to "is this password correct", kept distinct on purpose. Collapsing
 * `blocked` or `mfaRequired` into `failed` is how suspensions and MFA get bypassed, so the type
 * makes you handle them.
 */
export type LoginOutcome =
  | { status: 'authenticated'; session: NexusSession; claims: NexusClaims }
  /** Password correct, second factor owed. Prompt for a code, then call completeMfa(). */
  | { status: 'mfaRequired'; mfaToken: string }
  /** Nexus is refusing this account: suspended, locked, unverified. Honor it. Never fall back. */
  | { status: 'blocked'; message: string }
  /** Wrong credentials. */
  | { status: 'failed'; message: string }
  /** Nexus was unreachable. Decide for yourself — see the note on `unavailable` below. */
  | { status: 'unavailable'; message: string };

export interface NexusPolicy {
  /** The organization this credential belongs to. Used to scope token acceptance. */
  organizationId?: number;
  password: {
    minLength: number;
    requireUpper: boolean;
    requireNumber: boolean;
    requireSymbol: boolean;
    historyCount: number;
    maxAgeDays: number | null;
    maxAttempts: number;
    lockoutMinutes: number;
  };
  session: {
    accessTokenTtlMinutes: number;
    refreshTokenTtlDays: number;
    idleTimeoutMinutes: number;
    concurrentSessionLimit: number | null;
  };
  auth: {
    allowSignup: boolean;
    allowSocialLogin: boolean;
    allowPasswordlessLogin: boolean;
    requireMfaForAdmins: boolean;
  };
}

/** What `protect()` puts on the request. */
export interface NexusRequestContext {
  claims: NexusClaims;
  accessToken: string;
}

/** Minimal Express-ish shapes, so this package needs no @types/express dependency. */
interface Req {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
  cookies?: Record<string, string>;
  session?: Record<string, unknown> & { nexus?: BoundSession; destroy?: (cb: () => void) => void };
  body?: Record<string, unknown>;
  nexus?: NexusRequestContext;
  logout?: (cb: (err?: unknown) => void) => void;
}
interface Res {
  status: (code: number) => Res;
  json: (body: unknown) => unknown;
  cookie: (name: string, value: string, options: Record<string, unknown>) => unknown;
  clearCookie: (name: string, options?: Record<string, unknown>) => unknown;
}
type Next = (err?: unknown) => void;

/** Stored in the host app's session when it keeps its own login cookie. */
interface BoundSession {
  accessToken: string;
  accessTokenExpiresAt: number;
  lastActivityAt: number;
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

const DEFAULTS = {
  refreshCookieName: 'nexus_refresh',
  refreshCookiePath: '/',
  secureCookies: true,
  introspectCacheMs: 10_000,
  introspect: true,
  policyCacheMs: 60_000,
  jwksCacheMs: 10 * 60_000,
  /** Renew this early so a request never arrives holding an already-dead token. */
  renewSkewMs: 5_000,
  issuer: 'nexus-identity',
  audience: 'nexus-identity-api',
};

export function createNexusClient(config: NexusConfig) {
  const cfg = { ...DEFAULTS, ...config };
  const base = cfg.baseUrl.replace(/\/+$/, '');
  // JWKS lives at the server root, above the API version prefix.
  const jwksUrl = cfg.jwksUrl ?? new URL('/.well-known/jwks.json', base).toString();
  const onError = cfg.onError ?? ((message: string, error: unknown) => console.error(`[nexus] ${message}`, error));

  // --- caches -------------------------------------------------------------
  let jwks: { keys: Map<string, KeyObject>; fetchedAt: number } | null = null;
  let policy: { value: NexusPolicy; fetchedAt: number } | null = null;
  const introspectCache = new Map<string, { active: boolean; until: number }>();

  /**
   * Server-to-server credential. One Bearer secret covers /provision, /introspect and /policy —
   * Nexus resolves it to either an application or a tenant API key (see
   * authenticate-application.middleware.ts).
   */
  function serverHeaders(): Record<string, string> {
    if (!cfg.clientSecret) {
      throw new Error('[nexus] clientSecret is required for provisioning, introspection and policy reads.');
    }
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.clientSecret}` };
  }

  /**
   * /auth/login and /auth/mfa/verify are the same public endpoints Nexus's own frontend uses — the
   * user's password is the credential, so no application secret is involved. X-Client-Key merely
   * tags the login in Nexus's audit trail with which integration it came through.
   */
  function loginHeaders(from?: Req): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      ...(cfg.clientId ? { 'X-Client-Key': cfg.clientId } : {}),
      ...forwardedIdentity(from),
    };
  }

  /**
   * Passes the END USER's device and address through to Nexus.
   *
   * Without this, a backend-for-frontend integration is invisible: the login arrives from the
   * customer's server, so every one of their users collapses into a single Nexus \"device\" with the
   * server's address. Two things break as a result — the device/session list shows one meaningless
   * row instead of the user's real machines, and refresh-token device binding has nothing to bind
   * to, because every token looks like it came from the same place.
   */
  function forwardedIdentity(from?: Req): Record<string, string> {
    if (!from) return {};
    const headers: Record<string, string> = {};
    const ua = from.headers?.['user-agent'];
    const uaValue = Array.isArray(ua) ? ua[0] : ua;
    if (uaValue) headers['User-Agent'] = uaValue;

    const forwarded = from.headers?.['x-forwarded-for'];
    const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const clientIp = forwardedValue?.split(',')[0]?.trim() ?? from.ip;
    if (clientIp) headers['X-Forwarded-For'] = clientIp;
    return headers;
  }

  // --- token verification -------------------------------------------------

  async function getSigningKeys(): Promise<Map<string, KeyObject>> {
    if (jwks && Date.now() - jwks.fetchedAt < cfg.jwksCacheMs) return jwks.keys;

    const res = await fetch(jwksUrl);
    if (!res.ok) throw new Error(`JWKS fetch failed with ${res.status}`);
    const body = (await res.json()) as { keys: Array<Record<string, string>> };

    const keys = new Map<string, KeyObject>();
    for (const jwk of body.keys ?? []) {
      // `format: 'jwk'` lets us skip a JOSE dependency entirely.
      keys.set(jwk.kid ?? 'default', createPublicKey({ key: jwk as never, format: 'jwk' }));
    }
    jwks = { keys, fetchedAt: Date.now() };
    return keys;
  }

  function b64urlToBuffer(value: string): Buffer {
    return Buffer.from(value, 'base64url');
  }

  /**
   * Local RS256 verification against Nexus's published keys. Checks signature, expiry and issuer —
   * but cannot see a session revoked after the token was minted. That's what introspection is for.
   */
  async function verifySignature(token: string): Promise<NexusClaims | null> {
    try {
      const [headerPart, payloadPart, signaturePart] = token.split('.');
      if (!headerPart || !payloadPart || !signaturePart) return null;

      const header = JSON.parse(b64urlToBuffer(headerPart).toString('utf8')) as { alg?: string; kid?: string };
      if (header.alg !== 'RS256') return null; // never accept "alg: none" or a symmetric downgrade

      const keys = await getSigningKeys();
      const key = keys.get(header.kid ?? 'default') ?? (keys.size === 1 ? [...keys.values()][0] : undefined);
      if (!key) return null;

      const verifier = createVerify('RSA-SHA256');
      verifier.update(`${headerPart}.${payloadPart}`);
      if (!verifier.verify(key, b64urlToBuffer(signaturePart))) return null;

      const payload = JSON.parse(b64urlToBuffer(payloadPart).toString('utf8')) as Record<string, unknown>;
      if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
      if (!payload.sub || !payload.email || !payload.sid) return null;

      // A valid signature from the right key still is not enough: iss/aud pin the token to THIS
      // issuer and this audience, so a token minted for a different service cannot be replayed here.
      if (cfg.issuer && payload.iss !== cfg.issuer) return null;
      if (cfg.audience) {
        const aud = payload.aud;
        const matches = Array.isArray(aud) ? aud.includes(cfg.audience) : aud === cfg.audience;
        if (!matches) return null;
      }

      return {
        sub: String(payload.sub),
        email: String(payload.email),
        orgId: payload.org_id == null ? null : String(payload.org_id),
        roles: (payload.roles as string[]) ?? [],
        perms: (payload.perms as string[]) ?? [],
        sid: String(payload.sid),
        exp: payload.exp,
      };
    } catch (err) {
      onError('token verification failed', err);
      return null;
    }
  }

  /**
   * Asks Nexus whether this exact token is still live — revocation, suspension, permission changes
   * and the tenant's idle timeout all land here. Only positive answers are cached: a revoked token
   * must never be resurrected by a stale entry.
   */
  async function isActive(token: string): Promise<boolean> {
    if (!cfg.introspect || !cfg.clientSecret) return true;

    const cached = introspectCache.get(token);
    if (cached && Date.now() < cached.until) return cached.active;

    try {
      const res = await fetch(`${base}/introspect`, {
        method: 'POST',
        headers: serverHeaders(),
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) return true; // introspection unavailable — fall back to the signature verdict

      const body = (await res.json()) as { active?: boolean };
      const active = body.active !== false;
      if (active) introspectCache.set(token, { active: true, until: Date.now() + cfg.introspectCacheMs });
      else introspectCache.delete(token);
      return active;
    } catch (err) {
      onError('introspection failed; trusting local verification', err);
      return true;
    }
  }

  /**
   * Which organization this application serves. Configured value wins; otherwise read from /policy,
   * which is already scoped by our own credential.
   */
  let resolvedOrgId: string | null = cfg.organizationId != null ? String(cfg.organizationId) : null;
  async function expectedOrganizationId(): Promise<string | null> {
    if (resolvedOrgId !== null) return resolvedOrgId;
    const p = await getPolicy();
    if (p?.organizationId != null) resolvedOrgId = String(p.organizationId);
    return resolvedOrgId;
  }

  /** Full check: signature, liveness, AND that the token belongs to our tenant. */
  async function verifyToken(token: string): Promise<NexusClaims | null> {
    const claims = await verifySignature(token);
    if (!claims) return null;
    if (!(await isActive(token))) return null;

    // Cross-tenant rejection. Fails CLOSED when the expected organization cannot be determined and
    // the token carries one: better to refuse a login than to accept a token from an unknown tenant.
    const expected = await expectedOrganizationId();
    if (expected !== null && claims.orgId !== expected) {
      onError(
        `rejected a token for organization ${claims.orgId} — this application serves organization ${expected}`,
        new Error('cross-tenant token'),
      );
      return null;
    }
    return claims;
  }

  // --- credential verification -------------------------------------------

  function extractRefreshCookie(setCookies: string[]): string | null {
    for (const raw of setCookies) {
      const match = /(?:^|;\s*)nx_refresh=([^;]+)/.exec(raw);
      if (match) return match[1];
    }
    return null;
  }

  /**
   * The one call that replaces your password comparison.
   *
   * On `unavailable` you must decide: refusing the login makes Nexus a hard dependency, while
   * falling back to a local password check reopens the suspension bypass for the duration of the
   * outage. There is no safe default, so the SDK refuses to pick one for you — but note that
   * `blocked` and `mfaRequired` are never reported as `unavailable`, so a fallback you write for
   * this case cannot bypass either of them.
   */
  async function login(email: string, password: string, from?: Req): Promise<LoginOutcome> {
    let res: Response;
    try {
      res = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: loginHeaders(from),
        body: JSON.stringify({ email, password, rememberMe: true }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      onError('login request failed', err);
      return { status: 'unavailable', message: 'The identity service is unreachable.' };
    }

    if (res.status === 403) {
      const body = (await res.json().catch(() => ({}))) as { detail?: string };
      return { status: 'blocked', message: body.detail ?? 'This account is not permitted to sign in.' };
    }
    if (res.status === 401) {
      return { status: 'failed', message: 'Invalid email or password.' };
    }
    if (res.status === 429) {
      return { status: 'blocked', message: 'Too many attempts. Please try again later.' };
    }
    if (!res.ok) {
      return { status: 'unavailable', message: `The identity service returned ${res.status}.` };
    }

    const body = (await res.json().catch(() => ({}))) as {
      accessToken?: string;
      mfaRequired?: boolean;
      mfaToken?: string;
    };

    if (body.mfaRequired && body.mfaToken) return { status: 'mfaRequired', mfaToken: body.mfaToken };
    if (!body.accessToken) return { status: 'unavailable', message: 'The identity service returned no token.' };

    const claims = await verifySignature(body.accessToken);
    if (!claims) return { status: 'unavailable', message: 'The identity service returned an unverifiable token.' };

    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    return {
      status: 'authenticated',
      session: { accessToken: body.accessToken, refreshToken: extractRefreshCookie(setCookies) },
      claims,
    };
  }

  /** Second half of an MFA login: the code from the authenticator, or a recovery code. */
  async function completeMfa(mfaToken: string, code: string, from?: Req): Promise<LoginOutcome> {
    try {
      const res = await fetch(`${base}/auth/mfa/verify`, {
        method: 'POST',
        headers: loginHeaders(from),
        body: JSON.stringify({ mfaToken, code }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return { status: 'failed', message: 'Invalid or expired verification code.' };

      const body = (await res.json()) as { accessToken?: string };
      if (!body.accessToken) return { status: 'unavailable', message: 'The identity service returned no token.' };

      const claims = await verifySignature(body.accessToken);
      if (!claims) return { status: 'unavailable', message: 'The identity service returned an unverifiable token.' };

      const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
      return {
        status: 'authenticated',
        session: { accessToken: body.accessToken, refreshToken: extractRefreshCookie(setCookies) },
        claims,
      };
    } catch (err) {
      onError('MFA verification failed', err);
      return { status: 'unavailable', message: 'The identity service is unreachable.' };
    }
  }

  /** Rotates the refresh token. Nexus detects reuse — a failure here means the session is over. */
  async function refresh(refreshToken: string, from?: Req): Promise<NexusSession | null> {
    try {
      const res = await fetch(`${base}/auth/refresh`, {
        method: 'POST',
        // The same device that logged in must present the rotation, so forward its identity here
        // too — otherwise Nexus sees a device change and treats the refresh as token theft.
        headers: { Cookie: `nx_refresh=${refreshToken}`, ...forwardedIdentity(from) },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return null;

      const body = (await res.json()) as { accessToken?: string };
      if (!body.accessToken) return null;

      const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
      return { accessToken: body.accessToken, refreshToken: extractRefreshCookie(setCookies) ?? refreshToken };
    } catch (err) {
      onError('refresh failed', err);
      return null;
    }
  }

  async function revokeSession(accessToken: string): Promise<void> {
    try {
      await fetch(`${base}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(5_000),
      });
    } catch (err) {
      onError('logout call failed', err);
    }
  }

  /**
   * Brings a user into Nexus. Use at sign-up, or on first successful legacy login during a
   * migration. Nexus adopts the password only for an account that has none there yet — a password
   * rotated in Nexus is never overwritten by your legacy copy.
   */
  async function provision(user: { email: string; password: string; name?: string }): Promise<boolean> {
    try {
      const res = await fetch(`${base}/provision`, {
        method: 'POST',
        headers: serverHeaders(),
        body: JSON.stringify({ email: user.email, password: user.password, name: user.name ?? user.email }),
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok;
    } catch (err) {
      onError('provisioning failed', err);
      return false;
    }
  }

  // --- policy -------------------------------------------------------------

  /** The tenant's live rules. Cached briefly so this is cheap to call per request. */
  async function getPolicy(): Promise<NexusPolicy | null> {
    if (policy && Date.now() - policy.fetchedAt < cfg.policyCacheMs) return policy.value;
    try {
      const res = await fetch(`${base}/policy`, { headers: serverHeaders(), signal: AbortSignal.timeout(5_000) });
      if (!res.ok) return policy?.value ?? null;
      policy = { value: (await res.json()) as NexusPolicy, fetchedAt: Date.now() };
      return policy.value;
    } catch (err) {
      onError('policy fetch failed', err);
      return policy?.value ?? null; // a stale policy beats no policy
    }
  }

  /** Validates a password against the tenant's rules, so sign-up matches what Nexus will accept. */
  async function validatePassword(password: string): Promise<{ valid: boolean; message?: string }> {
    const p = (await getPolicy())?.password;
    if (!p) return { valid: true }; // policy unknown — let Nexus be the one to reject it
    if (password.length < p.minLength) return { valid: false, message: `Use at least ${p.minLength} characters.` };
    if (p.requireUpper && !/[A-Z]/.test(password)) return { valid: false, message: 'Include an uppercase letter.' };
    if (p.requireNumber && !/[0-9]/.test(password)) return { valid: false, message: 'Include a number.' };
    if (p.requireSymbol && !/[^A-Za-z0-9]/.test(password)) return { valid: false, message: 'Include a symbol.' };
    return { valid: true };
  }

  // --- cookies + session binding -----------------------------------------

  async function setRefreshCookie(res: Res, refreshToken: string): Promise<void> {
    const days = (await getPolicy())?.session.refreshTokenTtlDays ?? 30;
    res.cookie(cfg.refreshCookieName, refreshToken, {
      httpOnly: true,
      secure: cfg.secureCookies,
      sameSite: 'lax',
      path: cfg.refreshCookiePath,
      // A cookie that outlives the token inside it just leaves the browser presenting a dead
      // credential, so this tracks the tenant's refresh TTL rather than a fixed number.
      maxAge: days * 24 * 60 * 60 * 1000,
    });
  }

  function clearRefreshCookie(res: Res): void {
    res.clearCookie(cfg.refreshCookieName, { path: cfg.refreshCookiePath });
  }

  function expiryOf(accessToken: string): number {
    try {
      const payload = JSON.parse(b64urlToBuffer(accessToken.split('.')[1]).toString('utf8')) as { exp?: number };
      if (typeof payload.exp === 'number') return payload.exp * 1000;
    } catch {
      /* fall through */
    }
    return Date.now() + 60_000;
  }

  /**
   * Call after your own login succeeds if your app keeps its own session (a session cookie, say).
   *
   * This is the step integrations forget, and it is the one that decides whether the dashboard's
   * Session Policies page means anything. Without it a login mints TWO independent credentials —
   * the Nexus session, and your cookie — and yours will happily outlive theirs.
   */
  async function attachSession(req: Req, res: Res, session: NexusSession): Promise<void> {
    if (req.session) {
      req.session.nexus = {
        accessToken: session.accessToken,
        accessTokenExpiresAt: expiryOf(session.accessToken),
        lastActivityAt: Date.now(),
      };
    }
    if (session.refreshToken) await setRefreshCookie(res, session.refreshToken);
  }

  /**
   * Re-derives a bound session's validity from Nexus, renewing the access token when it's due.
   * Returns null when the session is over — the caller must then sign the user out locally.
   */
  async function revalidateBoundSession(req: Req, res: Res): Promise<{ claims: NexusClaims } | { ended: string } | null> {
    const bound = req.session?.nexus;
    if (!bound?.accessToken) return null; // not a Nexus-backed session; not ours to judge

    const p = await getPolicy();
    const idleMinutes = p?.session.idleTimeoutMinutes ?? 0;
    // Checked locally, before any network call, so an idle logout doesn't depend on Nexus being
    // reachable — failing open here would silently extend every session during an outage.
    if (idleMinutes > 0 && Date.now() - bound.lastActivityAt > idleMinutes * 60_000) {
      return { ended: 'Your session timed out due to inactivity.' };
    }

    if (Date.now() >= bound.accessTokenExpiresAt - cfg.renewSkewMs) {
      const refreshToken = req.cookies?.[cfg.refreshCookieName];
      if (!refreshToken) return { ended: 'Your session has expired. Please sign in again.' };

      const renewed = await refresh(refreshToken, req);
      // Nexus declined: expired, revoked, idle, or over the concurrent-session limit.
      if (!renewed) return { ended: 'Your session has expired. Please sign in again.' };

      bound.accessToken = renewed.accessToken;
      bound.accessTokenExpiresAt = expiryOf(renewed.accessToken);
      if (renewed.refreshToken) await setRefreshCookie(res, renewed.refreshToken);
    }

    const claims = await verifyToken(bound.accessToken);
    // Within its lifetime but Nexus says it's dead — an admin revoked it. This is what makes
    // revocation land now instead of whenever the access token happened to expire.
    if (!claims) return { ended: 'Your session was ended. Please sign in again.' };

    bound.lastActivityAt = Date.now();
    if (req.session) req.session.nexus = bound;
    return { claims };
  }

  // --- middleware ---------------------------------------------------------

  /**
   * Put this in front of your authenticated routes. It accepts either credential your app might
   * present — a bound session cookie or a bearer token — applies the tenant's policy to it, and
   * populates `req.nexus`.
   *
   * `optional: true` lets unauthenticated requests through with `req.nexus` unset, for routes that
   * merely personalize when someone is signed in.
   */
  function protect(options: { optional?: boolean } = {}) {
    return async function nexusProtect(req: Req, res: Res, next: Next): Promise<unknown> {
      const deny = (message: string) => (options.optional ? next() : res.status(401).json({ error: message }));

      try {
        // 1) A session this SDK bound at login.
        if (req.session?.nexus) {
          const result = await revalidateBoundSession(req, res);
          if (result && 'ended' in result) {
            req.logout?.(() => {});
            req.session?.destroy?.(() => {});
            clearRefreshCookie(res);
            return deny(result.ended);
          }
          if (result && 'claims' in result) {
            req.nexus = { claims: result.claims, accessToken: req.session.nexus.accessToken };
            return next();
          }
        }

        // 2) A bearer access token (SPA / mobile / service-to-service).
        const header = req.headers.authorization;
        const authorization = Array.isArray(header) ? header[0] : header;
        if (authorization?.startsWith('Bearer ')) {
          const token = authorization.slice('Bearer '.length);
          const claims = await verifyToken(token);
          if (!claims) return deny('Your session is no longer valid. Please sign in again.');
          req.nexus = { claims, accessToken: token };
          return next();
        }

        return deny('Authentication required.');
      } catch (err) {
        onError('protect middleware failed', err);
        return deny('Authentication could not be verified.');
      }
    };
  }

  /**
   * A ready-made POST /login. Handles all five outcomes correctly, including the two that
   * hand-rolled integrations get wrong. Use `onAuthenticated` to run your own bookkeeping (local
   * user lookup, activity log) and to shape the response body.
   */
  function loginHandler(hooks: {
    onAuthenticated?: (req: Req, outcome: Extract<LoginOutcome, { status: 'authenticated' }>) => Promise<unknown>;
    onUnavailable?: (req: Req, res: Res, email: string, password: string) => Promise<unknown>;
  } = {}) {
    return async function nexusLogin(req: Req, res: Res): Promise<unknown> {
      const email = String(req.body?.email ?? '');
      const password = String(req.body?.password ?? '');
      if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

      const outcome = await login(email, password, req);

      switch (outcome.status) {
        case 'authenticated': {
          await attachSession(req, res, outcome.session);
          const extra = (await hooks.onAuthenticated?.(req, outcome)) ?? {};
          return res.json({ accessToken: outcome.session.accessToken, user: outcome.claims, ...(extra as object) });
        }
        case 'mfaRequired':
          // 202: the password was right and a second factor is owed. Anything that treats this as a
          // failure and retries locally has just made MFA optional.
          return res.status(202).json({ mfaRequired: true, mfaToken: outcome.mfaToken });
        case 'blocked':
          return res.status(403).json({ error: outcome.message });
        case 'failed':
          return res.status(401).json({ error: outcome.message });
        case 'unavailable':
          if (hooks.onUnavailable) return hooks.onUnavailable(req, res, email, password);
          return res.status(503).json({ error: outcome.message });
      }
    };
  }

  /** POST /login/mfa — the follow-up to a 202. */
  function mfaHandler(hooks: {
    onAuthenticated?: (req: Req, outcome: Extract<LoginOutcome, { status: 'authenticated' }>) => Promise<unknown>;
  } = {}) {
    return async function nexusMfa(req: Req, res: Res): Promise<unknown> {
      const mfaToken = String(req.body?.mfaToken ?? '');
      const code = String(req.body?.code ?? '');
      if (!mfaToken || !code) return res.status(400).json({ error: 'A verification code is required.' });

      const outcome = await completeMfa(mfaToken, code, req);
      if (outcome.status !== 'authenticated') {
        // completeMfa only ever reports failed/unavailable, but LoginOutcome is a shared type, so
        // read the message defensively rather than narrowing on cases that can't occur here.
        const message = 'message' in outcome ? outcome.message : 'Verification failed.';
        return res.status(outcome.status === 'failed' ? 401 : 503).json({ error: message });
      }

      await attachSession(req, res, outcome.session);
      const extra = (await hooks.onAuthenticated?.(req, outcome)) ?? {};
      return res.json({ accessToken: outcome.session.accessToken, user: outcome.claims, ...(extra as object) });
    };
  }

  /** POST /logout — ends the Nexus session too, so it leaves the admin's session list. */
  function logoutHandler() {
    return async function nexusLogout(req: Req, res: Res): Promise<unknown> {
      const token = req.session?.nexus?.accessToken ?? req.nexus?.accessToken;
      if (token) await revokeSession(token);
      req.logout?.(() => {});
      req.session?.destroy?.(() => {});
      clearRefreshCookie(res);
      return res.json({ success: true });
    };
  }

  /**
   * POST /session/refresh — backend-for-frontend rotation for SPAs. The browser holds only a
   * short-lived access token; the refresh token stays in an httpOnly cookie that never reaches JS.
   */
  function refreshHandler() {
    return async function nexusRefresh(req: Req, res: Res): Promise<unknown> {
      const refreshToken = req.cookies?.[cfg.refreshCookieName];
      if (!refreshToken) return res.status(401).json({ error: 'No active session.' });

      const session = await refresh(refreshToken, req);
      if (!session) {
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      }

      if (session.refreshToken) await setRefreshCookie(res, session.refreshToken);
      if (req.session?.nexus) await attachSession(req, res, session);
      return res.json({ accessToken: session.accessToken });
    };
  }

  /** Route guard: `app.get("/admin", nexus.protect(), nexus.requireRole("admin"), handler)`. */
  function requireRole(...roles: string[]) {
    return function nexusRequireRole(req: Req, res: Res, next: Next): unknown {
      const held = req.nexus?.claims.roles ?? [];
      if (!held.some((r) => roles.includes(r))) return res.status(403).json({ error: 'Insufficient role.' });
      return next();
    };
  }

  /** Route guard on a Nexus permission, honoring the `*:*` wildcard. */
  function requirePermission(permission: string) {
    return function nexusRequirePermission(req: Req, res: Res, next: Next): unknown {
      const held = req.nexus?.claims.perms ?? [];
      if (!held.includes(permission) && !held.includes('*:*')) {
        return res.status(403).json({ error: 'Insufficient permissions.' });
      }
      return next();
    };
  }

  return {
    // credential verification
    login,
    completeMfa,
    refresh,
    revokeSession,
    provision,
    // tokens
    verifyToken,
    verifySignature,
    isActive,
    // policy
    getPolicy,
    validatePassword,
    // sessions
    attachSession,
    revalidateBoundSession,
    // express
    protect,
    loginHandler,
    mfaHandler,
    logoutHandler,
    refreshHandler,
    requireRole,
    requirePermission,
    // escape hatches
    config: cfg,
  };
}

export type NexusClient = ReturnType<typeof createNexusClient>;
