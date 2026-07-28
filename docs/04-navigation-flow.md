# Navigation Flow (Guards, Redirects, Sitemap)

## 1. The golden rule: "an authenticated user never sees `/login` or `/register` again"

Implemented as an Angular **functional guard** that runs on every navigation, not just once at boot:

```ts
// public-only.guard.ts — attached to /, /login, /register, /forgot-password
export const publicOnlyGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.hasValidSession()) {           // in-memory access token OR a live refresh cookie
    const roles = auth.currentUser()?.roles ?? [];
    return router.parseUrl(roles.includes('admin') || roles.includes('super_admin')
      ? '/admin/dashboard' : '/dashboard');
  }
  return true; // let them see the public/login page
};
```

`hasValidSession()` logic: if an in-memory access token exists and isn't expired → true. If not, but the `HttpOnly` refresh cookie is present (the app can't read it, but it can *attempt* a silent refresh), the guard calls `POST /auth/refresh` once at app bootstrap (an `APP_INITIALIZER`) — success populates the in-memory access token before any guard runs, so a page refresh doesn't bounce a logged-in user to `/login`.

## 2. The mirror rule: protected routes require a session

```ts
// auth.guard.ts — attached to /dashboard/**, /admin/**
export const authGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  if (!auth.hasValidSession()) return inject(Router).parseUrl('/login?returnTo=' + route.url);
  return true;
};

// role.guard.ts — attached to /admin/**
export const roleGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const roles = auth.currentUser()?.roles ?? [];
  return roles.some(r => ['admin','super_admin','manager','support','auditor','developer'].includes(r))
    || inject(Router).parseUrl('/dashboard'); // a plain "user" hitting /admin/* bounces to their own dashboard, not to login
};

// permission.guard.ts — attached to specific admin sub-routes (e.g. /admin/billing)
export const permissionGuard = (perm: string): CanActivateFn => () => {
  return inject(AuthService).hasPermission(perm) || inject(Router).parseUrl('/admin/dashboard');
};
```

An `HttpInterceptor` (`auth.interceptor.ts`) attaches `Authorization: Bearer <accessToken>` to every API call and, on a `401`, transparently calls `/auth/refresh` once and replays the original request; a second `401` after that means the refresh truly failed → clears in-memory state → hard redirect to `/login`.

## 3. Sitemap

```
/                                Public landing
/features /pricing /docs /contact /about     Public marketing pages
/login /register /forgot-password /verify-email/:token   publicOnlyGuard
/auth/oauth/:provider/callback   OAuth redirect target (no guard — validates state itself)

/dashboard                       authGuard                     ── User Dashboard shell (sidebar)
  /dashboard                       overview/home
  /dashboard/profile                name/photo/phone/company/timezone/language
  /dashboard/security                password/MFA/recovery codes
  /dashboard/devices                trusted devices list
  /dashboard/sessions                active sessions list + revoke
  /dashboard/api-keys                self-service API keys (if Developer role)
  /dashboard/audit-logs              "my activity" (reads activity_logs, not the admin audit_logs)
  /dashboard/notifications
  /dashboard/billing
  /dashboard/support

/admin                           authGuard + roleGuard          ── Admin Dashboard shell (sidebar)
  /admin/dashboard                   analytics overview
  /admin/users                       permissionGuard('users:read')
  /admin/organizations               permissionGuard('organizations:read')
  /admin/roles                       permissionGuard('roles:read')
  /admin/permissions                 permissionGuard('permissions:read')
  /admin/oauth-providers             permissionGuard('identity_providers:manage')
  /admin/identity-providers          permissionGuard('identity_providers:manage')
  /admin/auth-settings               permissionGuard('settings:manage')
  /admin/password-policies           permissionGuard('settings:manage')
  /admin/session-policies            permissionGuard('settings:manage')
  /admin/security-logs               permissionGuard('security_logs:read')
  /admin/audit-logs                  permissionGuard('audit_logs:read')
  /admin/analytics                   permissionGuard('reports:read')
  /admin/emails /sms /templates      permissionGuard('templates:manage')
  /admin/api-keys                    permissionGuard('api_keys:manage')
  /admin/webhooks                    permissionGuard('webhooks:manage')
  /admin/billing /subscriptions      permissionGuard('billing:manage')
  /admin/reports                     permissionGuard('reports:read')
  /admin/settings                    permissionGuard('settings:manage')

/unauthorized                     shown by any guard's fallback when a permission check fails silently isn't enough context
/404
```

## 4. Why each dashboard page exists (one line each, per your requirement)

| Page | User showed up because... |
|---|---|
| Dashboard home | wants a status-at-a-glance: recent logins, security score, quick actions |
| Profile | needs to correct/update personal info shown to the org and used for communication |
| Security | wants to harden or audit their own account (password/MFA/recovery codes) |
| Devices | wants to see/remove machines that can access their account |
| Sessions | wants to see/kill live logged-in sessions (e.g. "I left myself logged in at a cafe") |
| API Keys | is a Developer-role user integrating a tenant's app with the platform API |
| Audit/Activity Logs | wants to confirm "was that really me" for a security event |
| Notifications | wants to control what emails/SMS/in-app alerts they receive |
| Billing | wants to see/change their org's plan (if they have billing permission) |
| Support | wants to open a ticket / see docs without leaving the app |
| Admin → Users | tenant admin is managing the org's people |
| Admin → Organizations | Super Admin managing multi-org platform structure |
| Admin → Roles/Permissions | admin is defining "who can do what" |
| Admin → OAuth/Identity Providers | developer/admin is wiring up Google/GitHub/SAML-later connections |
| Admin → Auth/Password/Session Policies | admin is setting the security posture for their whole org |
| Admin → Security/Audit Logs | auditor/admin investigating an incident or doing a compliance review |
| Admin → Analytics/Reports | admin wants adoption/security metrics |
| Admin → Emails/SMS/Templates | admin is customizing outbound communication branding/copy |
| Admin → API Keys/Webhooks | developer managing server-to-server integration |
| Admin → Billing/Subscriptions | admin managing the org's paid plan |
| Admin → Settings | tenant-wide configuration catch-all |
