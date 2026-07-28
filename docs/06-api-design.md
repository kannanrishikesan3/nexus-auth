# API Design

Base URL: `/api/v1`. Auth: `Bearer <access JWT>` unless marked **Public**. All admin routes additionally require the listed **permission** (enforced by `requirePermission()` middleware, see [03-authorization-flow.md](03-authorization-flow.md)). Full machine-readable contract is generated via **Swagger/OpenAPI** (`GET /api/v1/docs`) directly from the DTOs/decorators — this table is the human index into that spec.

## 1. Authentication (`/auth`) — all Public unless noted

| Method & Path | Body | Response | Notes |
|---|---|---|---|
| `POST /auth/register` | `{name,email,password,confirmPassword}` | `201 {message}` | writes `users`, `email_tokens` |
| `GET /auth/verify-email/:token` | — | `200 {accessToken}` + refresh cookie | auto-login on success |
| `POST /auth/login` | `{email,password,rememberMe}` | `200 {accessToken,user}` or `202 {mfaRequired,mfaToken}` | rate-limited |
| `POST /auth/mfa/verify` | `{mfaToken,code}` | `200 {accessToken,user}` + refresh cookie | completes login after MFA gate |
| `POST /auth/refresh` | (refresh cookie) | `200 {accessToken}` + rotated refresh cookie | rotation + reuse-detection |
| `POST /auth/logout` | — (**Auth**) | `204` | revokes current session/family |
| `POST /auth/logout-all` | — (**Auth**) | `204` | revokes all sessions/families |
| `POST /auth/forgot-password` | `{email}` | `200` (always) | no user enumeration |
| `POST /auth/reset-password` | `{token,newPassword}` | `200` | revokes all sessions |
| `POST /auth/change-password` | `{currentPassword,newPassword}` (**Auth**) | `200` | revokes other sessions |
| `POST /auth/magic-link` | `{email}` | `200` | |
| `GET /auth/magic-link/:token` | — | `200 {accessToken}` + cookie | |
| `POST /auth/otp/request` | `{email\|phone}` | `200` | |
| `POST /auth/otp/verify` | `{email\|phone, code}` | `200 {accessToken}` + cookie | |
| `GET /auth/oauth/:provider` | — | `302` → provider consent | provider ∈ google/github/microsoft/apple/linkedin/facebook |
| `GET /auth/oauth/:provider/callback` | `?code&state` | `302` → `/dashboard` + cookie set | |
| `GET /.well-known/jwks.json` | — | JWKS | resource servers fetch the public key here |

## 2. Current User Self-Service (`/me`) — **Auth** required, ownership-scoped, no extra permission

| Method & Path | Purpose |
|---|---|
| `GET /me` | profile summary for the dashboard shell |
| `PATCH /me/profile` | update name/photo/phone/company/timezone/locale |
| `POST /me/email/change-request` | added post-design: `{newEmail,password}` — step-up auth, mails a confirmation link to the new address, old address gets a heads-up |
| `GET /email-change/:token` **(Public)** | confirms the change; only takes effect once clicked — see [02-user-and-auth-flows.md](02-user-and-auth-flows.md) |
| `GET /me/security` | MFA status, password age |
| `POST /me/mfa/enable` → `POST /me/mfa/confirm` → `POST /me/mfa/disable` | MFA lifecycle |
| `GET /me/mfa/recovery-codes` | one-time display after generation |
| `GET /me/devices` / `DELETE /me/devices/:id` | list / revoke a trusted device |
| `GET /me/sessions` / `DELETE /me/sessions/:id` | list / revoke one active session |
| `GET /me/activity` | reads `activity_logs` |
| `GET /me/notifications` / `PATCH /me/notifications/:id/read` | in-app notification center |
| `GET/POST/DELETE /me/api-keys` | self-service keys (Developer role) |

## 3. Admin — Users (`/admin/users`) — permission prefix `users:*`

| Method & Path | Permission | Effect |
|---|---|---|
| `GET /admin/users` | `users:read` | paginated, filter by org/status/role |
| `GET /admin/users/:id` | `users:read` | detail |
| `GET /admin/users/:id/roles` | `users:read` | assigned roles (added post-design: the admin UI needs a read path, not just the write endpoints below) |
| `GET /admin/users/:id/organizations` | `users:read` | organization memberships |
| `GET /admin/users/:id/permissions` | `users:read` | direct permission overrides |
| `POST /admin/users` | `users:create` | admin-created account (skips email verify or sends invite, configurable) |
| `PATCH /admin/users/:id` | `users:update` | edit profile fields |
| `DELETE /admin/users/:id` | `users:delete` | soft delete |
| `POST /admin/users/:id/suspend` \| `/unsuspend` | `users:suspend` | |
| `POST /admin/users/:id/lock` \| `/unlock` | `users:lock` | |
| `POST /admin/users/:id/reset-password` | `users:password:reset` | issues `password_reset_tokens` |
| `POST /admin/users/:id/verify-email` | `users:verify` | |
| `POST /admin/users/:id/mfa/reset` | `users:mfa:reset` | |
| `POST /admin/users/:id/roles` \| `DELETE .../roles/:roleId` | `roles:assign` | writes `user_roles` |
| `POST /admin/users/:id/organizations` | `organizations:manage` | writes `organization_members` |
| `POST /admin/users/:id/permissions` | `permissions:assign` | writes `user_permissions` |

## 4. Admin — Organizations, Roles, Permissions

| Method & Path | Permission | Notes |
|---|---|---|
| `GET/POST/PATCH/DELETE /admin/organizations[/:id]` | `organizations:*` | Super Admin scope mostly |
| `GET/POST/PATCH/DELETE /admin/roles[/:id]` | `roles:*` | `is_system=1` roles reject PATCH/DELETE |
| `POST /admin/roles/:id/permissions` \| `DELETE .../permissions/:permId` | `roles:manage` | writes `role_permissions` |
| `GET /admin/permissions` | `permissions:read` | catalog listing, mostly seed data |

## 5. Admin — Identity & Security Configuration

| Method & Path | Permission | Notes |
|---|---|---|
| `GET/POST/PATCH/DELETE /admin/identity-providers[/:id]` | `identity_providers:manage` | client id/secret (write-only, never returned), scopes, enabled flag |
| `GET/PATCH /admin/oauth-providers` | `identity_providers:manage` | toggle social login providers |
| `GET/PATCH /admin/auth-settings` | `settings:manage` | global toggles: allow signup, allow social, require MFA-for-admins |
| `GET/PATCH /admin/password-policies` | `settings:manage` | writes `password_policies` |
| `GET/PATCH /admin/session-policies` | `settings:manage` | writes `session_policies` |

## 6. Admin — Observability

| Method & Path | Permission | Notes |
|---|---|---|
| `GET /admin/security-logs` | `security_logs:read` | failed logins, lockouts, reuse-detection events |
| `GET /admin/audit-logs` | `audit_logs:read` | filterable by actor/action/date |
| `GET /admin/analytics` | `reports:read` | signups, logins, MFA adoption over time |
| `GET /admin/reports` | `reports:read` | exportable CSV/PDF summaries |

## 7. Admin — Communications

| Method & Path | Permission |
|---|---|
| `GET/PATCH /admin/emails` , `/sms` | `templates:manage` |
| `GET/POST/PATCH/DELETE /admin/templates[/:id]` | `templates:manage` |

## 8. Developer Surface — API Keys & Webhooks

| Method & Path | Permission |
|---|---|
| `GET/POST/DELETE /admin/api-keys[/:id]` | `api_keys:manage` |
| `GET/POST/PATCH/DELETE /admin/webhooks[/:id]` | `webhooks:manage` |
| `POST /admin/webhooks/:id/test` | `webhooks:manage` — fires a sample payload |
| `POST /introspect` | **API key**, not user JWT — added post-design so an integrating product's *backend* can check a Nexus access token server-to-server: `Authorization: Bearer <api_key>` + body `{token}` → `{active, sub, orgId, roles, perms, exp}`. Always 200; `active` carries the verdict. |
| `GET/POST/PATCH/DELETE /admin/applications[/:id]` | `api_keys:manage` — added post-design. A tenant's own products that delegate sign-in to Nexus. Creation returns a `nxa_...` client secret **once**. |
| `GET /admin/applications/:id/users` | `api_keys:manage` — the end users of one application |
| `POST /admin/applications/:id/rotate-secret` | `api_keys:manage` — returns a new client secret, invalidating the old |
| `POST /provision` | **Application client secret** (`Authorization: Bearer nxa_...`), not a user JWT. Called by an application's backend right after *its own* login proved a password correct. Body `{email, name, password}` → upserts that person as an **end user of the calling application**, inside that application's organization, with the plain `user` role — deliberately no organization of their own and no admin role. Never used by a browser. |

## 9. Billing

| Method & Path | Permission |
|---|---|
| `GET /admin/billing` | `billing:read` |
| `PATCH /admin/billing/subscription` | `billing:manage` |
| `GET /admin/billing/invoices` | `billing:read` |

## 10. Conventions

- **Pagination:** `?page=&pageSize=` → `{data:[], meta:{page,pageSize,total}}`
- **Errors:** RFC7807-style `{type,title,status,detail,traceId}` — `traceId` correlates to a log line for support
- **Idempotency:** all `POST` that create billable/side-effecting resources accept `Idempotency-Key` header
- **Versioning:** breaking changes ship as `/api/v2`; v1 stays live per a published deprecation window
