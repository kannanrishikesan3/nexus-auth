# @nexus-identity/node

Official Node/Express SDK for Nexus Identity. Hands sign-in, session policy, MFA, revocation and audit over to Nexus in about ten lines.

Node 18+. No dependencies.

## Why an SDK exists

No identity provider can enforce a session policy inside someone else's application without that application asking. Auth0 ships `express-openid-connect`, Clerk ships `@clerk/express`, Okta ships `okta-auth-js` — same reason. Nexus owns the rules; this library applies them per request.

What must *not* happen is customers hand-writing that library. Every integration we have watched go wrong went wrong in the same three places:

1. Treating **202 MFA required** or **403 suspended** as "couldn't verify", then falling back to a local password check — which silently bypasses both.
2. Keeping the app's own login cookie as an independent credential, so it outlives the Nexus session and every setting on the dashboard becomes decoration.
3. Verifying the token's signature and stopping there, so a revoked session keeps working until the token expires on its own.

This package gets those right once.

## Install

```bash
npm install @nexus-identity/node
```

```env
NEXUS_BASE_URL=https://auth.example.com/api/v1
NEXUS_CLIENT_ID=app_xxxxxxxxxxxx
NEXUS_CLIENT_SECRET=nxa_xxxxxxxxxxxxxxxxxxxx
```

Both values come from **Admin → Applications**. The secret is shown only at creation and rotation. Server-side only — never ship it to a browser.

## Setup

```ts
// nexus.ts
import { createNexusClient } from "@nexus-identity/node";

export const nexus = createNexusClient({
  baseUrl: process.env.NEXUS_BASE_URL!,
  clientId: process.env.NEXUS_CLIENT_ID!,
  clientSecret: process.env.NEXUS_CLIENT_SECRET!,
  secureCookies: process.env.NODE_ENV === "production",
});
```

## Wire it up

```ts
import { nexus } from "./nexus";

app.post("/api/login", nexus.loginHandler({
  onAuthenticated: async (req, { claims }) => {
    const user = await Users.findOne({ where: { email: claims.email } });
    return { user: { id: user.id, role: user.role } };
  },
}));

app.post("/api/login/mfa", nexus.mfaHandler());
app.post("/api/session/refresh", nexus.refreshHandler());
app.post("/api/logout", nexus.logoutHandler());

// Everything below is governed by the tenant's Session Policies.
app.use("/api", nexus.protect());

app.get("/api/reports", nexus.requirePermission("reports:read"), handler);
app.get("/api/admin", nexus.requireRole("admin", "super_admin"), handler);
```

`protect()` accepts either credential your app might present — a session bound by this SDK, or a bearer access token — applies the tenant's idle timeout and revocation checks, renews the token silently when it's due, and populates `req.nexus` with `{ claims, accessToken }`.

## If you already have your own login session

Passport, `express-session`, NextAuth: bind it once at login.

```ts
req.login(user, async () => {
  await nexus.attachSession(req, res, session);
  res.json({ ok: true });
});
```

This is the step that decides whether the Session Policies page means anything. Skip it and a login mints two independent credentials — the Nexus session, and your cookie — and yours will outlive theirs.

## Sign-up and migration

```ts
// Sign-up: validate against the tenant's password policy first.
const { valid, message } = await nexus.validatePassword(password);
if (!valid) return res.status(400).json({ error: message });
await nexus.provision({ email, password, name });

// Migration: hand over the credential on a successful legacy login.
if (await bcrypt.compare(password, user.passwordHash)) {
  await nexus.provision({ email: user.email, password, name: user.name });
}
```

Nexus adopts the password only for an account that has none there yet, so a password later rotated in Nexus is never reverted to your legacy copy.

## The `unavailable` outcome

`login()` returns one of five statuses, and the SDK deliberately refuses to pick a default for `unavailable`:

| status | meaning | what to do |
|---|---|---|
| `authenticated` | signed in | proceed |
| `mfaRequired` | password correct, second factor owed | respond 202, then `completeMfa()` |
| `blocked` | suspended, locked, or rate limited | respond 403. **Never** fall back |
| `failed` | wrong credentials | respond 401 |
| `unavailable` | Nexus unreachable | your call — see below |

Refusing the login makes Nexus a hard dependency. Falling back to a local password check reopens the suspension bypass for the length of the outage. There is no safe default, so you choose via `loginHandler({ onUnavailable })`. Note that `blocked` and `mfaRequired` are *never* reported as `unavailable`, so whatever fallback you write cannot bypass either of them.

## Configuration

| option | default | notes |
|---|---|---|
| `baseUrl` | — | required, e.g. `https://auth.example.com/api/v1` |
| `clientId` | — | tags logins in the Nexus audit trail |
| `clientSecret` | — | the `nxa_…` secret; also accepts a tenant API key for introspection/policy only |
| `jwksUrl` | `/.well-known/jwks.json` on the same origin | note: server **root**, not under `/api/v1` |
| `issuer` | `nexus-identity` | expected `iss` |
| `audience` | `nexus-identity-api` | expected `aud` |
| `refreshCookieName` | `nexus_refresh` | the cookie this SDK sets to hold the Nexus refresh token |
| `refreshCookiePath` | `/` | keep it narrow |
| `secureCookies` | `true` | set `false` for local HTTP |
| `introspect` | `true` | `false` accepts revocation-at-token-expiry instead |
| `introspectCacheMs` | `10000` | how long a *positive* result may be reused; negatives are never cached |
| `onError` | `console.error` | unexpected-failure hook |

## API

**Credentials** — `login`, `completeMfa`, `refresh`, `revokeSession`, `provision`
**Tokens** — `verifyToken` (signature + liveness), `verifySignature` (local only), `isActive`
**Policy** — `getPolicy`, `validatePassword`
**Sessions** — `attachSession`, `revalidateBoundSession`
**Express** — `protect`, `loginHandler`, `mfaHandler`, `logoutHandler`, `refreshHandler`, `requireRole`, `requirePermission`
