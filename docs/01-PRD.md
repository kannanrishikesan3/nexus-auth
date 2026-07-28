# Product Requirements Document — "Nexus Identity" (Auth0-class Enterprise Identity Platform)

## 1. Why this document comes before any code

Auth0, Clerk, Okta, Firebase Auth, Supabase Auth and Cognito are not "login forms" — they are **Identity Planes**: a control plane (admin console, policy engine, tenant config) sitting on top of a data plane (token issuance, session validation, MFA challenge, federation) that every other product in the company depends on. Get the data model or the token lifecycle wrong on day one and you are rewriting the whole system under live tenants later. So we fix the product decisions first.

### 1.1 What the five incumbents actually do differently (and what we take from each)

| Platform | Core architectural idea | What we borrow |
|---|---|---|
| **Auth0** | "Universal Login" — a single hosted authentication surface every app redirects to, backed by "Rules/Actions" (extensibility pipeline) and a strict tenant → connection → application hierarchy | Central Authorization Server pattern, Actions-style extensibility points, per-application connection config |
| **Okta** | Enterprise-first: Organizations, Groups, and **very** granular admin roles (super org admin vs. app admin vs. help-desk admin), SCIM provisioning as a first-class citizen | Fine-grained admin RBAC, Organization-scoped roles, SCIM-shaped user lifecycle |
| **Clerk** | Best-in-class end-user UX: prebuilt session management UI, device list, "multi-session" browser support, drop-in components | Sessions & Devices UI as first-class dashboard pages, polished self-service security center |
| **Firebase Auth** | Radically simple SDK-first integration, anonymous → permanent account upgrade, tight mobile SDK story | Simplicity of the client contract (one `/token` refresh call, one SDK interceptor) |
| **Supabase Auth (GoTrue)** | Open, Postgres-native, row-level-security friendly, magic link & OTP as equal citizens to password | Passwordless/OTP/Magic Link treated as first-class login methods, not bolted on |
| **AWS Cognito** | Hard separation of **User Pools** (authentication) vs **Identity Pools** (authorization to cloud resources), token-heavy (ID token vs Access token vs Refresh token) | Explicit separation of "who are you" (AuthN) vs "what can you do" (AuthZ) tokens/claims |

**Positioning statement:** Nexus Identity is a self-hosted, multi-tenant Identity-as-a-Service platform that gives engineering teams an Auth0-equivalent Universal Login + Admin Console, with Okta-grade RBAC/organizations and Clerk-grade end-user session UX, on a MySQL + Redis + Node/TS stack we fully own.

## 2. Problem Statement

Companies building B2B/B2C SaaS re-implement the same 20 hard problems (password hashing, JWT rotation, MFA, session revocation, audit trails, RBAC) badly, once per product. Buying Auth0/Okta is expensive at scale and cedes control of the identity data plane (a compliance concern for regulated customers). Nexus Identity exists so a platform team can run **one** identity service behind every internal and external product.

## 3. Target Users / Personas

| Persona | Goal | Primary surface |
|---|---|---|
| **End User** (consumer of a tenant's app) | Register, log in, manage own security (MFA, devices, sessions) with minimal friction | Public site, User Dashboard |
| **Tenant Admin** (Super Admin/Admin) | Configure the identity system for their org: users, roles, connections, password policy | Admin Dashboard |
| **Support Agent** | Look up a user, reset MFA, unlock an account — without seeing billing or global settings | Admin Dashboard (scoped by permission) |
| **Auditor / Compliance** | Read-only access to audit logs, security logs, reports | Admin Dashboard (read-only role) |
| **Developer (tenant's engineering team)** | Integrate via API keys, OAuth clients, webhooks; read Swagger docs | Developer settings, API Keys, Webhooks |

## 4. Scope

### 4.1 In scope (V1 — what this design covers end-to-end)
- Public marketing site (landing, pricing, docs entry point)
- Email/password auth with verification, forgot/reset password, change password
- JWT access tokens + rotating refresh tokens, Redis-backed session store
- MFA (TOTP) with recovery codes; device & session management; "logout all devices"
- Magic Link and OTP (passwordless) login
- Social/enterprise login: Google, GitHub, Microsoft, Apple, LinkedIn, Facebook (OAuth2/OIDC)
- RBAC: Roles → Permissions → Role-Permissions → User-Roles, Organization-scoped
- Full Admin Console: users, organizations, roles/permissions, IdP connections, auth/password/session policies, security & audit logs, analytics, email/SMS templates, API keys, webhooks, billing/subscriptions, reports, settings
- Audit logging & activity logging for every security-relevant action
- Notifications (in-app + email/SMS dispatch)

### 4.2 Explicitly out of scope for V1 (documented so nobody "forgets" it — it's deferred, not missing)
- SCIM inbound provisioning (design leaves room for it via the `oauth_accounts`/organizations model, not built now)
- SAML IdP-initiated SSO (OIDC/OAuth2 covers V1; SAML is Phase 2)
- Usage-based billing metering (billing pages are UI shells over Stripe-style subscription state, not a metering engine)
- Native mobile SDKs (web-first; mobile SDKs consume the same REST API later)

## 5. Non-Functional Requirements

| Category | Requirement |
|---|---|
| **Security** | Argon2id password hashing, JWT RS256 (asymmetric — resource servers verify with public key only), refresh-token rotation with reuse detection, rate limiting on auth endpoints, audit-log immutability (append-only), secrets never logged |
| **Multi-tenancy** | Every user belongs to ≥1 Organization; roles/permissions can be global (platform) or org-scoped; data access always filtered by `organization_id` |
| **Availability** | Stateless API servers behind a load balancer; session/refresh-token state in Redis + MySQL so any instance can serve any request |
| **Compliance-readiness** | Audit trail covers who/what/when/from-where for every privileged action (foundation for SOC2) |
| **Performance** | Login p95 < 300ms excluding network; JWT verification is local (no DB round-trip) via RS256 public key |

## 6. Success Metrics (V1)

- Time-to-first-login for a new tenant < 10 minutes (self-serve)
- 100% of privileged admin actions produce an audit log row
- Zero plaintext secrets/passwords in logs or DB (verified by code review checklist)
- Session/device list accurately reflects real revocation within 1 request cycle

## 7. Full Feature Inventory (traceability matrix — every item below maps to a DB table + API route + UI page later in this doc set)

**Public site:** Landing (Hero, Features, Enterprise Security, Pricing, Testimonials, Customers, Integrations, FAQ, Footer), Navbar (Home/Features/Pricing/Docs/Contact/About/Login/Register/Start Free Trial)

**Authentication:** Register, Login, Logout, Remember Me, Forgot/Reset/Change Password, Email Verification, JWT issuance, Refresh Token Rotation, Session Management, Active Devices, Logout current/all devices, Magic Link, OTP Login, Passwordless, Social login (Google/GitHub/Microsoft/Apple/LinkedIn/Facebook)

**User Dashboard:** Dashboard home, Profile (name/photo/phone/company/timezone/language), Security (password, MFA enable/disable/reset, recovery codes, active sessions, trusted devices), Devices, Sessions, API Keys, Audit Logs, Notifications, Billing, Support, Logout

**Admin Console:** Dashboard/Analytics, Users (create/delete/suspend/lock/unlock/reset-password/verify-email/assign role+org+permissions), Organizations, Roles, Permissions, OAuth Providers, Identity Providers, Auth Settings, Password Policies, Session Policies, Security Logs, Audit Logs, Emails/SMS/Templates, API Keys, Webhooks, Billing/Subscriptions, Reports, Settings

**Roles (platform-level RBAC ladder):** Super Admin, Admin, Manager, Support, Auditor, Developer, User, Guest — see [03-authorization-flow.md](03-authorization-flow.md) for the permission matrix.

---
Next: [02-user-and-auth-flows.md](02-user-and-auth-flows.md) · [03-authorization-flow.md](03-authorization-flow.md) · [04-navigation-flow.md](04-navigation-flow.md)
