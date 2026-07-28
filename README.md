# Nexus Identity

An Auth0-class enterprise identity platform — Node.js/Express/TypeScript API on MySQL + Redis, React + Vite + shadcn/ui frontend.

Full design docs (PRD, flows, schema, API surface, architecture/sequence diagrams) live in [docs/](docs/). Start with [docs/01-PRD.md](docs/01-PRD.md).

**Integrating your own product with Nexus?** → [docs/08-integration-guide.md](docs/08-integration-guide.md) — step-by-step, using the live TrustCenter integration as the worked example.

## Project layout

```
auth0/
├── docs/       Product & architecture design docs
├── backend/    Express API — auth, RBAC, orgs, sessions, MFA, admin console, workers
└── frontend/   React SPA — public site, auth flows, user dashboard, admin console
```

## Running locally

Requires MySQL 8, Redis, and Node.js 20+.

### Backend

```bash
cd backend
cp .env.example .env        # fill in DB credentials + an RS256 keypair (see comment in .env.example)
npm install
npm run migrate             # create schema
npm run seed                 # seed RBAC roles/permissions + a bootstrap Super Admin
npm run dev                  # API on :4000
npm run dev:worker           # background email/sms/webhook workers (separate process)
```

The seeder prints a bootstrap Super Admin email/password to the console — log in with it once, then rotate the password immediately in any real environment.

### Frontend

```bash
cd frontend
npm install
npm run dev                  # SPA on :4200, proxies /api to localhost:4000
```

## What's implemented vs. pluggable

The full spine — registration, email verification with auto-login, login, MFA (TOTP + recovery codes), refresh-token rotation with reuse detection, logout, password reset/change, magic link, OTP, RBAC with organization scoping, and the full admin console (users, organizations, roles, permissions, policies, audit/security logs, analytics, API keys, webhooks, templates, billing shell) — is real, working code, verified end-to-end against live MySQL and Redis (see `docs/` for the exact flows).

A few integration points are intentionally pluggable adapters rather than live third-party accounts, since those require credentials only you can provision:
- **Social/enterprise login** (Google, GitHub, Microsoft, Apple, LinkedIn, Facebook) — config-driven OAuth2 client in `backend/src/modules/oauth/oauth.config.ts`; add client ID/secret via the admin console or `.env` to activate a provider.
- **Email/SMS delivery** — falls back to a console "dev transport" when no SMTP host / SMS provider is configured (see `backend/src/jobs/*.worker.ts`).
- **Billing** — a thin shell over `organizations.plan`, meant as the mount point for a real Stripe-style integration.
