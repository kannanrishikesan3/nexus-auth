# Folder Structure

## 1. Backend — Node.js + Express + TypeScript (Clean Architecture)

Layering rule: **Controller → Service → Repository → Model**. Controllers never touch Sequelize directly; Services never touch `req`/`res`; Repositories are the only layer that runs queries. This is what lets the API swap MySQL for another store later without touching business logic.

```
backend/
├── src/
│   ├── config/
│   │   ├── database.ts            # Sequelize connection, pool sizing
│   │   ├── redis.ts
│   │   ├── jwt.ts                 # RS256 keypair loading, TTL constants
│   │   └── swagger.ts
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.service.ts
│   │   │   ├── auth.repository.ts
│   │   │   ├── dto/
│   │   │   │   ├── register.dto.ts
│   │   │   │   ├── login.dto.ts
│   │   │   │   └── reset-password.dto.ts
│   │   │   ├── validators/
│   │   │   │   └── auth.validators.ts   # class-validator / zod schemas
│   │   │   └── auth.routes.ts
│   │   ├── users/          { controller, service, repository, dto/, users.routes.ts }
│   │   ├── organizations/  { ... }
│   │   ├── roles/          { ... }
│   │   ├── permissions/    { ... }
│   │   ├── sessions/       { ... }
│   │   ├── devices/        { ... }
│   │   ├── mfa/            { ... }
│   │   ├── oauth/          { google.strategy.ts, github.strategy.ts, ... }
│   │   ├── identity-providers/ { ... }
│   │   ├── policies/       { password-policy, session-policy }
│   │   ├── audit-logs/     { ... }
│   │   ├── activity-logs/  { ... }
│   │   ├── notifications/  { ... , providers/email.provider.ts, providers/sms.provider.ts }
│   │   ├── api-keys/       { ... }
│   │   ├── webhooks/       { ..., webhook-dispatcher.service.ts }
│   │   ├── templates/      { ... }
│   │   ├── billing/        { ... }
│   │   └── analytics/      { ... }
│   ├── models/                    # Sequelize models — 1:1 with DB tables in 05-database-design.md
│   │   ├── user.model.ts
│   │   ├── role.model.ts
│   │   ├── permission.model.ts
│   │   ├── role-permission.model.ts
│   │   ├── user-role.model.ts
│   │   ├── organization.model.ts
│   │   ├── session.model.ts
│   │   ├── refresh-token.model.ts
│   │   ├── device.model.ts
│   │   ├── audit-log.model.ts
│   │   ├── activity-log.model.ts
│   │   ├── email-token.model.ts
│   │   ├── password-reset-token.model.ts
│   │   ├── oauth-account.model.ts
│   │   ├── notification.model.ts
│   │   └── index.ts               # associations wired here
│   ├── middleware/
│   │   ├── authenticate.middleware.ts     # verify JWT, populate req.user
│   │   ├── require-permission.middleware.ts
│   │   ├── scope-to-organization.middleware.ts
│   │   ├── rate-limit.middleware.ts       # Redis token bucket
│   │   ├── validate.middleware.ts         # runs DTO validators, 400 on failure
│   │   ├── audit-log.middleware.ts        # writes audit_logs post-response
│   │   └── error-handler.middleware.ts    # RFC7807 error shape
│   ├── common/
│   │   ├── errors/                # AppError, UnauthorizedError, ForbiddenError, ...
│   │   ├── utils/                 # hashing.ts (Argon2id), tokens.ts, geoip.ts
│   │   └── types/
│   ├── jobs/                      # BullMQ workers backed by Redis
│   │   ├── send-email.worker.ts
│   │   ├── send-sms.worker.ts
│   │   └── dispatch-webhook.worker.ts
│   ├── database/
│   │   ├── migrations/            # Sequelize migrations, one file per table
│   │   └── seeders/                # roles/permissions/system-role seed data
│   ├── app.ts                     # Express app assembly, global middleware order
│   └── server.ts                  # entrypoint
├── test/
│   ├── unit/                      # service-layer tests, repositories mocked
│   └── integration/                # supertest against a test DB
├── .env.example
├── package.json
└── tsconfig.json
```

## 2. Frontend — React 18 + Vite + TypeScript + shadcn/ui

> Superseded the originally-specified Angular 20 + Material stack per direct instruction mid-build. Same page inventory, same guard/interceptor responsibilities — just React Router + a hand-rolled Context/hooks layer instead of Angular's DI, and Tailwind + Radix-based shadcn/ui primitives instead of Material.

```
frontend/
├── src/
│   ├── components/ui/                        # shadcn-style primitives (Button, Input, Card, Dialog, Table,
│   │   │                                      # DropdownMenu, Badge, Select, Switch, Tabs, Sheet, Avatar, Toast...)
│   ├── lib/
│   │   ├── api-client.ts                     # fetch wrapper: attaches Bearer token, 401 → silent refresh → replay
│   │   ├── utils.ts                          # cn() class-merge helper
│   │   └── query-client.ts                   # TanStack Query client
│   ├── context/
│   │   └── auth-context.tsx                  # currentUser, hasValidSession(), hasPermission(), login/logout
│   ├── hooks/
│   │   ├── use-auth.ts
│   │   └── use-permission.ts
│   ├── api/                                  # one file per backend module, typed request/response
│   │   ├── auth.ts  users.ts  organizations.ts  roles.ts  sessions.ts  devices.ts  mfa.ts
│   │   ├── audit-logs.ts  notifications.ts  api-keys.ts  webhooks.ts  templates.ts  billing.ts  analytics.ts
│   ├── routes/
│   │   ├── guards/                           # RequireAuth, PublicOnly, RequireRole, RequirePermission wrapper components
│   │   └── router.tsx                        # route tree, lazy-loaded pages, guards attached here
│   ├── layouts/
│   │   ├── public-layout.tsx                 # navbar + footer shell
│   │   ├── dashboard-layout.tsx              # user sidebar shell
│   │   └── admin-layout.tsx                  # admin sidebar shell
│   ├── pages/
│   │   ├── public/                           # landing, features, pricing, docs, contact, about
│   │   ├── auth/                             # login, register, forgot/reset-password, verify-email, mfa-challenge, oauth-complete
│   │   ├── dashboard/                        # overview, profile, security, devices, sessions, api-keys, audit-logs, notifications, billing, support
│   │   └── admin/                            # users, organizations, roles, permissions, providers, policies, logs, analytics, templates, api-keys, webhooks, billing, settings
│   ├── styles/globals.css                    # Tailwind layers + CSS variable theme (light/dark)
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── tailwind.config.ts
├── vite.config.ts
└── package.json
```

Every `features/admin/<x>` folder maps 1:1 to a sidebar item in [04-navigation-flow.md](04-navigation-flow.md) and a route guarded by the matching permission from [03-authorization-flow.md](03-authorization-flow.md); every `core/services/*.ts` maps 1:1 to the API groups in [06-api-design.md](06-api-design.md).
