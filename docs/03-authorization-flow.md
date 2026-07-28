# Authorization Flow (RBAC + Permissions + Organization Scoping)

## 0. Two classes of person (added post-design — the tenant/application separation)

Before the RBAC detail below makes sense, the distinction that governs all of it:

| | **Tenant member** | **End user** |
|---|---|---|
| Who | Signed up for Nexus directly (e.g. Rishi) | Signed up for a *customer's product* (e.g. a TrustCenter user) |
| How they get in | `POST /auth/register` → gets their own organization + `admin` role | `POST /provision` by an application's backend → joins **that application's** organization with the `user` role |
| Own organization? | Yes | **No** — they live inside the tenant's organization |
| Nexus admin console | Yes | **Never** — `/me` reports `accountType: 'end_user'` and the frontend blocks them |
| Knows Nexus exists? | Yes | Usually not |

This mirrors Auth0: a tenant owner manages their apps in the dashboard; their end users only ever see the product they signed up for. Getting this wrong (giving every provisioned user their own org + `admin`) was a real defect fixed after the first implementation — see `src/scripts/backfill-fix-end-users.ts`.

## 1. Model

```
users ──< user_roles >── roles ──< role_permissions >── permissions
  │                                                              
  └──< organization_members >── organizations
```

- A **permission** is a string like `users:create`, `users:delete`, `roles:assign`, `billing:manage`, `audit_logs:read` — resource:action shape, same convention Okta/Auth0 fine-grained-authorization use.
- A **role** is a named bundle of permissions (`role_permissions`).
- A **user** gets roles two ways: **platform-level** (`user_roles.organization_id IS NULL` — applies everywhere, e.g. Super Admin) or **organization-scoped** (`user_roles.organization_id = X` — applies only within org X, e.g. "Manager of Acme Corp").
- Every admin API request is therefore authorized against: *does this user have a role, in this org, granting this permission?*

## 2. Role Ladder & Default Permission Grants

| Role | Intended holder | Representative permissions (not exhaustive — full grid lives in `role_permissions` seed data) |
|---|---|---|
| **Super Admin** | Platform operator | `*:*` (every permission, every org — the only role that bypasses org-scoping) |
| **Admin** | Tenant owner | `users:*`, `roles:*`, `organizations:manage(own)`, `settings:*`, `billing:*` within their org |
| **Manager** | Team lead | `users:create`, `users:read`, `users:update`, `roles:assign` (cannot delete users or edit billing) |
| **Support** | Help desk | `users:read`, `users:update:limited` (reset password, unlock, verify email only), `mfa:reset` — **no** delete, **no** role assignment |
| **Auditor** | Compliance | `audit_logs:read`, `security_logs:read`, `reports:read` — read-only, everywhere in their org |
| **Developer** | Tenant engineer | `api_keys:*`, `webhooks:*`, `oauth_providers:read`, `identity_providers:read` |
| **User** | End user | Permissions over **own** resources only (`profile:update:self`, `sessions:read:self`, `devices:read:self`) — enforced by row-ownership check, not the RBAC table |
| **Guest** | Unauthenticated/limited | Public routes only; no permissions |

## 3. Enforcement — Middleware Pipeline (every protected API request)

```
Request
  → authenticate()      // verifies JWT signature+exp, loads req.user = {id, orgId, sessionId}
  → loadPermissions()    // reads perms[] from JWT claim (fast path) — falls back to DB+Redis-cache
                          // lookup if perms were invalidated (role changed) since token issue
  → requirePermission('users:delete')   // throws 403 if missing
  → scopeToOrganization()               // injects WHERE organization_id = req.user.orgId
                                         // into the repository call unless role is Super Admin
  → controller
```

**Why permissions are also cached in the JWT, not just checked against the DB every time:** avoids a DB round-trip per request (Cognito/Auth0 both do this — claims-in-token). **Why there's still a DB/Redis fallback:** if an admin revokes a role mid-session, the change must take effect before the 15-minute access token naturally expires. Mechanism: role/permission mutations write a `perm_version` bump on the user row; the middleware compares the JWT's embedded `perm_version` to the live value (one cheap Redis GET) and forces a silent re-auth (via refresh) if stale.

## 4. Admin-on-User Actions — Table of Effect

| Admin action | Permission required | API | Table(s) changed | Audit event |
|---|---|---|---|---|
| Create user | `users:create` | `POST /admin/users` | `users` | `admin.user.create` |
| Delete user | `users:delete` | `DELETE /admin/users/:id` | `users` (soft delete: `deleted_at`) | `admin.user.delete` |
| Suspend user | `users:suspend` | `POST /admin/users/:id/suspend` | `users.status='suspended'` + revoke all sessions | `admin.user.suspend` |
| Lock / Unlock | `users:lock` | `POST /admin/users/:id/lock` \| `/unlock` | `users.locked_until` | `admin.user.lock` / `unlock` |
| Reset password | `users:password:reset` | `POST /admin/users/:id/reset-password` | `password_reset_tokens` (admin-initiated flag) | `admin.user.password_reset` |
| Verify email | `users:verify` | `POST /admin/users/:id/verify-email` | `users.email_verified_at` | `admin.user.verify_email` |
| Assign role | `roles:assign` | `POST /admin/users/:id/roles` | `user_roles` | `admin.user.role_assign` |
| Assign organization | `organizations:manage` | `POST /admin/users/:id/organizations` | `organization_members` | `admin.user.org_assign` |
| Assign permission (direct override) | `permissions:assign` | `POST /admin/users/:id/permissions` | `user_permissions` (direct grant table, overrides role for edge cases) | `admin.user.perm_assign` |

Every row above hits the **same** `AuditLogMiddleware`, which records `actor_id` (the admin), `target_id` (the affected user), the diff, IP, and timestamp — this is what makes the Admin → Security Logs / Audit Logs pages meaningful.

## 5. Password / Session Policy Enforcement (Admin-configurable, tenant-wide)

`password_policies` and `session_policies` tables (one active row per organization) drive:
- Registration/reset validators (`min_length, require_upper, require_number, require_symbol, history_count, max_age_days`)
- Login lockout (`max_attempts, lockout_minutes`)
- Session TTLs (`access_token_ttl_minutes, refresh_token_ttl_days, idle_timeout_minutes, concurrent_session_limit`)

These are read once per org and cached in Redis (`policy:{org_id}`), invalidated on admin save — so policy changes apply platform-wide without redeploying.
