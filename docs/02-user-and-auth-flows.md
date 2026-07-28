# User, Registration, Login & Session Flows

Every step below states: **why the user is here**, **what the button click does**, **which API is called**, **which table(s) change**, **which token is minted**, and **where the redirect goes**.

## 1. Registration Flow

```
/  →  click "Register"  →  /register  →  fill form  →  Create Account
   →  save user (MySQL)  →  generate email verification token
   →  send verification email  →  /verify-email/:token  →  Account Activated
   →  auto-login  →  /dashboard
```

| Step | Page/Action | Why the user is here | Button → API call | Table(s) written | Token(s) minted | Redirect |
|---|---|---|---|---|---|---|
| 1 | `/register` | Wants an account | Submit → `POST /api/v1/auth/register` `{name, email, password, confirmPassword}` | `users` (row inserted, `status='pending_verification'`, `password_hash` = Argon2id(password)); `email_tokens` (verification token, 24h TTL) | none yet | → `/verify-email-notice` (shows "check your inbox") |
| 2 | Email sent | System needs to prove ownership of the email | Backend calls internal `EmailService.sendVerification()` (queued via Redis + a worker, template from `email_templates`) | `notifications` (row: type=`email_verification`, status=`sent`) | none | n/a |
| 3 | `/verify-email/:token` | User clicked the link in their inbox | Page load → `GET /api/v1/auth/verify-email/:token` | `email_tokens` marked `used_at`; `users.status` → `active`, `users.email_verified_at` set | none | on success → auto-login step |
| 4 | Auto-login | Product decision: don't make a just-verified user log in again | Backend, in the **same request** as step 3, calls the internal login procedure for that user | `sessions` (new row), `refresh_tokens` (new row), `devices` (upsert by fingerprint), `audit_logs` (`event=register_verified_autologin`) | **Access JWT** (RS256, 15 min, claims below) + **Refresh Token** (opaque random 256-bit, 30 days, rotating) | → `/dashboard` |

**Validators (backend, before controller runs):** `RegisterDto` — email format + uniqueness (`users.email` unique index), password ≥ 12 chars with complexity per `password_policies` (see 03), `confirmPassword === password`. Rejected requests never touch the `users` table.

**Why Argon2id, not bcrypt:** memory-hard, resists GPU cracking better at equivalent settings — this is a security-sensitive greenfield choice, not a legacy constraint.

## 2. Login Flow

```
/login → Email + Password + Remember Me → Login API → Validate Password
       → Generate JWT → Generate Refresh Token → Store Session → Store Device
       → Audit Log → Redirect (role-based)
```

| Step | Detail |
|---|---|
| **Page** | `/login` — reached by an unauthenticated user (guard logic in [04-navigation-flow.md](04-navigation-flow.md) ensures an authenticated user never sees this page) |
| **Submit** | `POST /api/v1/auth/login` `{email, password, rememberMe}` |
| **Middleware chain** | `rateLimiter('login')` (Redis token-bucket, 10/min/IP + 5/min/email) → `validate(LoginDto)` → controller |
| **Password validation** | `AuthService.validateCredentials()`: fetch `users` row by email, check `status IN ('active')` (else 403 with reason — locked/suspended/pending), compare `Argon2id.verify(password, users.password_hash)`. Failure → increment `login_attempts` row, and after N failures within a window → set `users.locked_until` (account lock policy, see 03) |
| **MFA gate** | If `users.mfa_enabled = true`: response is `202 {mfaRequired: true, mfaToken}` (a short-lived, single-purpose token — **not** an access token) instead of final tokens. Client then calls `POST /api/v1/auth/mfa/verify {mfaToken, code}`. Only after that succeeds does the flow continue to "Generate JWT" below. |
| **Generate JWT (Access Token)** | RS256, 15 min TTL. Claims: `sub` (user id), `org_id`, `roles: [...]`, `perms: [...]` (flattened, cached), `sid` (session id), `iat/exp`. Signed with the platform's private key; resource servers only ever need the public key (`/.well-known/jwks.json`). |
| **Generate Refresh Token** | Opaque, cryptographically random 256-bit value. **Not** a JWT — this is deliberate: refresh tokens must be revocable by DB lookup, not just by expiry. Stored **hashed** (SHA-256) in `refresh_tokens` with `family_id` (rotation family), `expires_at` = 30 days if `rememberMe` else session-only (7 days), `device_id` FK. |
| **Store Session** | `sessions` row: `user_id, device_id, ip_address, user_agent, location (GeoIP), created_at, last_active_at, expires_at`. This is what powers the "Active Sessions" UI later — it is the human-readable session, distinct from the cryptographic refresh-token record. |
| **Store Device** | `devices` upsert keyed on `(user_id, device_fingerprint)` — fingerprint derived from a first-party cookie + UA hash, **not** used for security decisions alone, only for labeling ("Chrome on macOS — last seen..."). |
| **Audit Log** | `audit_logs` row: `actor_id=user.id, action='login.success', target_type='user', target_id=user.id, ip, user_agent, metadata`. A parallel `activity_logs` row is written for the user-facing "recent activity" feed (audit_logs is the compliance record; activity_logs is the product-UX record — different retention/read-paths). |
| **Response to client** | Access token in JSON body (kept in memory by the SPA, never localStorage) + Refresh token in an `HttpOnly, Secure, SameSite=Strict` cookie scoped to `/api/v1/auth/refresh`. This split is deliberate: XSS can't steal the refresh token because JS never sees it; CSRF is mitigated because the cookie only round-trips to one endpoint and that endpoint requires a matching double-submit header. |
| **Redirect** | Frontend `AuthService.login()` resolves → checks `roles` claim → `role includes 'admin' or 'super_admin'` → `router.navigate(['/admin/dashboard'])`; else → `router.navigate(['/dashboard'])`. |

### 2.1 Refresh Token Rotation (how "staying logged in" works)

```
Access token expires (15 min) → SPA's HTTP interceptor gets 401
   → calls POST /api/v1/auth/refresh (cookie sent automatically)
   → server looks up refresh_tokens by hash(cookie value)
   → valid & unused? → issue NEW access token + NEW refresh token
   → OLD refresh token row marked used_at (single use)
   → NEW refresh token keeps same family_id
   → if a refresh token is presented that is already used_at != null
        → REUSE DETECTED → revoke entire family_id (all descendant tokens)
        → force logout, audit_logs('refresh.reuse_detected'), alert
```
This is the same "refresh token rotation with automatic reuse detection" pattern Auth0 documents — it turns a stolen refresh token into a tripwire: the legitimate user's next refresh attempt fails and the whole session family is killed, bounding the attacker's window.

### 2.2 Logout

| Action | API | Effect |
|---|---|---|
| Logout current device | `POST /api/v1/auth/logout` | Deletes/invalidates the current `sessions` row + marks its `refresh_tokens` family `revoked_at`; clears the refresh cookie; `audit_logs('logout')` |
| Logout all devices | `POST /api/v1/auth/logout-all` | Marks **all** `sessions` for `user_id` inactive + **all** `refresh_tokens` families `revoked_at`; every other tab/device's next API call gets 401 → interceptor redirects to `/login` |

### 2.3 Forgot / Reset / Change Password

- **Forgot:** `POST /api/v1/auth/forgot-password {email}` → always returns 200 (no user enumeration) → if user exists, insert `password_reset_tokens` (1h TTL) + send email.
- **Reset:** `POST /api/v1/auth/reset-password {token, newPassword}` → validate token unused/unexpired → update `users.password_hash` → **revoke all existing sessions/refresh_tokens for that user** (password reset always kills all other sessions — security policy) → `audit_logs('password.reset')`.
- **Change (while logged in):** `POST /api/v1/auth/change-password {currentPassword, newPassword}` (requires valid access token) → verify current → update hash → revoke all *other* sessions (keep the current one) → `audit_logs('password.change')`.

## 3. Passwordless / Magic Link / OTP

| Method | Flow |
|---|---|
| **Magic Link** | `POST /auth/magic-link {email}` → `email_tokens` (`type='magic_link'`, 15 min TTL) → email with `/auth/magic-link/:token` → `GET` verifies token, single-use → runs the same "Generate JWT/Refresh/Session/Device/Audit" sequence as Login §2 |
| **OTP** | `POST /auth/otp/request {email or phone}` → 6-digit code stored **hashed** in `email_tokens`/an OTP-purpose row, 5 min TTL, rate-limited to 1/30s → `POST /auth/otp/verify {code}` → same post-auth sequence as Login §2 |

## 4. Social / Enterprise Login (OAuth2/OIDC)

```
Click "Continue with Google" → redirect to Google consent screen (state param = CSRF nonce, stored server-side/Redis)
   → Google redirects back to /api/v1/auth/oauth/google/callback?code=...&state=...
   → server validates state, exchanges code for Google tokens, fetches profile
   → find-or-create users row by (email) match or oauth_accounts(provider, provider_user_id)
   → oauth_accounts upsert (user_id, provider, provider_user_id, access_token(encrypted), refresh_token(encrypted))
   → same post-auth sequence as Login §2 (JWT, refresh, session, device, audit)
   → redirect to /dashboard or /admin/dashboard
```
Each provider (Google/GitHub/Microsoft/Apple/LinkedIn/Facebook) is a row in the admin-configurable `Identity Providers` table (client id/secret, scopes, enabled flag) — so ops can enable/disable/rotate credentials without a deploy.

## 5. MFA (TOTP) Lifecycle

| Action | API | Table | Note |
|---|---|---|---|
| Enable | `POST /security/mfa/enable` → returns QR/secret | `mfa_secrets` (secret encrypted at rest), pending until first `POST /security/mfa/confirm {code}` succeeds, then `users.mfa_enabled=true` | Generates **10 recovery codes**, shown once, stored hashed in `mfa_recovery_codes` |
| Disable | `POST /security/mfa/disable {password}` | `users.mfa_enabled=false`, `mfa_secrets` row deleted | Requires password re-auth (step-up) |
| Reset (admin-assisted) | Admin: `POST /admin/users/:id/mfa/reset` | Same as disable, done by an admin with `users:mfa:reset` permission | `audit_logs` records **actor** (admin) acting **on** target user — critical for compliance |
| Recovery codes download | `GET /security/mfa/recovery-codes` (only right after generation, never re-servable) | reads `mfa_recovery_codes` | Codes are single-use; using one marks it consumed and decrements remaining count shown in UI |

## 6. Change Email (added post-design)

Email is an identity fact tied to login and recovery, so changing it is a two-step, step-up-authenticated flow — never a plain profile field edit.

```
Profile → "Change email" → enter new email + current password
   → POST /me/email/change-request
   → verify password → users.pending_email = newEmail
   → email_tokens (type='change_email', 1h TTL) mailed to the NEW address
   → a heads-up email also goes to the OLD address ("if this wasn't you...")
   → user clicks the link in the new inbox → GET /email-change/:token (public — no session required)
   → users.email = pending_email, pending_email = NULL, email_verified_at = now()
   → audit_logs('user.email_change_confirmed')
```

No user enumeration: requesting a change to an email already taken by another account silently no-ops (same generic success response either way). The confirm step re-checks uniqueness too, in case the address was claimed by someone else in the window between request and confirmation.

---
See [03-authorization-flow.md](03-authorization-flow.md) for how `roles`/`perms` claims are computed and enforced, and [04-navigation-flow.md](04-navigation-flow.md) for what happens on every subsequent page load.
