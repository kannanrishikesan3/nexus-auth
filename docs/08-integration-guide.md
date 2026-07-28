# Integrating a Product with Nexus Identity

A step-by-step guide for connecting your own product to Nexus so Nexus handles login, sessions, MFA, and policy — using the live TrustCenter integration as the worked example.

> **Verified working.** Every behaviour described here is covered by an automated end-to-end test:
> ```bash
> cd stakflo-trust-backend && npm run test:nexus-e2e
> ```
> Last run: **21/21 passed** (tenant setup, policy enforcement, session delegation, refresh rotation, instant revocation, suspend propagation, audit/security logs).

---

## 1. The model: who is who

Nexus separates two kinds of person, and getting this right is the whole basis of the integration:

| | **Tenant member** | **End user** |
|---|---|---|
| Example | Rishi | A TrustCenter customer |
| Signs up | directly with Nexus (`/register`) | through *your product*, provisioned into your tenant |
| Own organization? | Yes — it's their tenant | No — they live inside the tenant |
| Nexus admin console | Yes | **Never** |
| Knows Nexus exists? | Yes | Usually not |

```
Nexus Platform
  └── Rishi's Organization              ← tenant: admin rights, sees the dashboard
        └── Application "TrustCenter"   ← holds the credentials your backend uses
              └── End users             ← role `user`, no org of their own, no dashboard
```

This mirrors Auth0: a tenant owner manages apps in the dashboard; their end users only ever see the product they signed up for.

---

## 2. Step-by-step: connect your product

### Step 1 — Register as a tenant

Go to **http://localhost:4200/register**, sign up, and verify your email. You automatically get:

- your own organization
- the `admin` role in it
- default password + session policies

You land in the **Admin Console**.

### Step 2 — Create an Application

**Admin → Applications → Add application**

| Field | Example |
|---|---|
| Name | `TrustCenter` |
| Allowed origins | `http://localhost:3000` |

You get back a **client ID** and a **client secret** (`nxa_…`).

> The secret is shown **once**. Copy it immediately — you can only replace it (rotate), never re-read it.

### Step 3 — Configure your product's backend

```bash
# .env in your product's backend
NEXUS_BASE_URL=http://localhost:4310/api/v1
NEXUS_API_KEY=nxa_...            # the Application client secret from Step 2

# Optional — defaults shown, only needed for non-local Nexus
NEXUS_JWKS_URL=http://localhost:4310/.well-known/jwks.json
NEXUS_ISSUER=nexus-identity
NEXUS_AUDIENCE=nexus-identity-api
NEXUS_INTROSPECT=true            # false = skip revocation checks (see §5)
```

### Step 4 — Verify credentials at login

Your login handler asks Nexus instead of checking a password itself:

```
POST {NEXUS_BASE_URL}/auth/login
{ "email": "...", "password": "...", "rememberMe": true }
```

| Response | Meaning | What your backend must do |
|---|---|---|
| `200 { accessToken, user }` | Correct | Log them in, use this token as the session |
| `202 { mfaRequired, mfaToken }` | Password correct, second factor owed | Show a code prompt → **Step 5**. **Never** fall back to a local password here |
| `403 { detail }` | Suspended / locked / unverified | Reject, showing Nexus's reason. **Never** fall back |
| `401` | Wrong credentials or unknown email | Reject (or fall back, if you're mid-migration — see §6) |

> ⚠️ Collapsing `202` or `403` into "couldn't verify" and falling back to a local password makes MFA and suspension **bypassable**. Both were real bugs found during this integration.

### Step 5 — Complete the MFA challenge

```
POST {NEXUS_BASE_URL}/auth/mfa/verify
{ "mfaToken": "<from step 4>", "code": "123456" }
→ 200 { accessToken, user }
```

The code is a 6-digit TOTP **or** a 10-character recovery code. The challenge expires after 5 minutes.

### Step 6 — Hold the session

Nexus returns:
- **access token** — a short-lived RS256 JWT (lifetime set by your session policy)
- **refresh token** — in a `Set-Cookie` header

Recommended (what TrustCenter does — a backend-for-frontend):

1. Send the **access token** to your frontend; it goes in `Authorization: Bearer …`
2. Keep the **refresh token** in your own `httpOnly` cookie so browser JS never touches it
3. Set that cookie's `maxAge` from `refreshTokenTtlDays` in the policy — **not** a hardcoded value, or the cookie outlives the token inside it

### Step 7 — Accept the token on protected routes

Two options:

**a) Verify locally (fast, no network call)** — fetch Nexus's public key from `/.well-known/jwks.json` and verify the RS256 signature. Cache the key.

**b) Introspect (authoritative)** — ask Nexus:
```
POST {NEXUS_BASE_URL}/introspect
Authorization: Bearer {NEXUS_API_KEY}
{ "token": "<user's access token>" }
→ 200 { active, sub, email, orgId, roles, perms, exp }
```
Always returns `200`; `active` carries the verdict.

**Do both** — verify locally for speed, then introspect to catch revocation (see §5). TrustCenter does exactly this with a 10-second positive-only cache.

### Step 8 — Refresh and logout

```
POST {NEXUS_BASE_URL}/auth/refresh     # send the refresh token as a cookie
POST {NEXUS_BASE_URL}/auth/logout      # Authorization: Bearer <access token>
POST {NEXUS_BASE_URL}/auth/logout-all  # ends every session for that user
```

Refresh tokens **rotate**: each use issues a new one and retires the old. Replaying a retired token is treated as theft — Nexus revokes the entire token family and logs `refresh.reuse_detected`.

---

## 3. Bringing your existing users across

If your product already has its own users, migrate them lazily with **zero downtime and no forced password reset**:

```
POST {NEXUS_BASE_URL}/provision
Authorization: Bearer {NEXUS_API_KEY}
{ "email": "...", "name": "...", "password": "<the password you just verified>" }
```

Call this **right after your own login succeeds**. The user becomes an end user of your Application, in your tenant, with the plain `user` role.

The migration then runs itself:

1. First login → Nexus doesn't know them → falls back to your local password → succeeds → provisions them into Nexus
2. Every login after → Nexus verifies them
3. Once everyone has logged in once, you can drop the local fallback

Also call `/provision` on **registration** and on **password reset**, so the two stores never drift. (Skipping it on reset means the user resets locally while Nexus keeps accepting the *old* password — and since Nexus is tried first, their new password appears not to work.)

---

## 4. What the tenant controls from the Nexus dashboard

Everything below applies to your product **without any code change on your side**.

| Admin page | Effect on your product | Verified |
|---|---|---|
| **Password Policies** → min length, upper/number/symbol | Your register + reset + change-password reject non-compliant passwords | ✅ set 20 → a 16-char password was refused |
| **Password Policies** → max attempts, lockout minutes | Failed logins lock the account at the tenant's threshold | ✅ set 3 → locked after 3 wrong tries |
| **Session Policies** → access token TTL | Token lifetime your product receives | ✅ set 5 min → token was exactly 5 min |
| **Session Policies** → refresh token TTL | Real session length | ✅ set 3 days → cookie + token both 3 days |
| **Session Policies** → idle timeout | Session dies after inactivity, even mid-TTL | ✅ enforced on refresh |
| **Session Policies** → concurrent limit | Oldest sessions retired past the limit | ✅ set 2 → 4 logins left 2 sessions |
| **Auth Settings** → allow signup | Turns off self-registration in your product | ✅ |
| **Users** → suspend / lock / delete | Blocks login in your product, with Nexus's reason surfaced | ✅ suspend → *"This account has been suspended."* |
| **Users** → reset MFA | Clears their authenticator | ✅ |
| **Applications** → enable/disable, rotate secret | Kills your product's access instantly | ✅ |
| **Audit Logs / Security Logs** | Every login, suspend, policy change, attributed to actor + target | ✅ 101 audit / 6 security events |
| **Analytics → Logins by integration** | Per-application login volume | ✅ requires `X-Client-Key` — see §7 |

Policy reads are cached ~60s on the product side, so a change can take up to a minute to appear.

---

## 5. Instant revocation

A signed JWT would normally stay valid until it expires, no matter what happens server-side. Nexus keeps a revocation set that `logout`, `logout-all`, session revoke, device revoke, and suspend all publish to.

Your product only sees this if it **introspects** (Step 7b). With `NEXUS_INTROSPECT=false` you fall back to revocation-at-token-expiry.

✅ Verified: after `logout-all`, the same token returned **401 from both Nexus and TrustCenter**.

---

## 6. Migration safety rules

Learned from real bugs hit while building this:

1. **Never fall back to a local password on `403` or `202`.** Those mean "Nexus is refusing" and "MFA owed" — falling through makes suspension and MFA bypassable.
2. **Sync passwords to Nexus on reset**, or users can't use their new password.
3. **Read the policy for cookie lifetimes.** A hardcoded 30-day cookie holding a 3-day token produces confusing 401s.
4. **`/introspect` accepts an Application secret or a tenant API key.** It originally accepted only the latter, so introspection silently failed and revocation quietly stopped working — a fail-open worth watching for.
5. **Rotating an Application secret breaks your product immediately** until you update its config. There's no grace period.

---

## 7. Attributing activity to your product

Send your Application secret as `X-Client-Key` on login calls:

```
POST {NEXUS_BASE_URL}/auth/login
X-Client-Key: nxa_...
```

Logins are then tagged in the audit log and broken out under **Admin → Analytics → Logins by integration**. A wrong key is rejected outright rather than silently going untracked.

---

## 8. Webhooks

**Admin → Webhooks** → add a URL and pick events. Nexus POSTs JSON on every audited event.

- Signed with HMAC-SHA256 in `X-Nexus-Signature` — verify it with the secret shown at creation
- **5 attempts** with exponential backoff (~2.5 minutes of outage tolerance)
- Every attempt is logged: `GET /admin/webhooks/:id/deliveries` shows status, error, and duration

✅ Verified: dead endpoint → 5 failed attempts logged; endpoint restored → delivered in 17ms.

---

## 9. Reference: TrustCenter's implementation

| Concern | File |
|---|---|
| Credential verification, MFA, refresh, logout, provisioning | `src/lib/nexusLogin.ts` |
| Token verification + revocation check | `src/lib/nexusAuth.ts` |
| Policy fetch + password validation | `src/lib/nexusPolicy.ts` |
| Login hook (Nexus first, local fallback) | `src/passport.ts` — `LocalStrategy` |
| Session issuance, MFA endpoint, refresh, logout | `src/controllers/authController.ts` |
| Request authentication | `src/middleware/auth.ts` — `ensureAuth` |
| End-to-end test | `src/scripts/e2e-nexus-integration.cjs` |

---

## 10. Local URLs

| Service | URL |
|---|---|
| Nexus admin/dashboard | http://localhost:4200 |
| Nexus API | http://localhost:4310/api/v1 |
| Nexus API docs (Swagger) | http://localhost:4310/api/v1/docs |
| Nexus JWKS | http://localhost:4310/.well-known/jwks.json |
| TrustCenter app | http://localhost:3000 |
| TrustCenter API | http://localhost:9002 |

> `localhost` only works when both services share a machine/network. For a real deployment, Nexus must be reachable at an address your product's backend can resolve, and `ADDITIONAL_CORS_ORIGINS` in Nexus's `.env` must list any browser origin that calls it directly.
