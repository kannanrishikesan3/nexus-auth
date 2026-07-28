# Database Design (MySQL 8)

Design principles: every table that can be multi-tenant carries `organization_id`; every mutable table carries `created_at/updated_at`; nothing is hard-deleted where an audit trail matters (`deleted_at` soft-delete on `users`); secrets are stored **hashed or encrypted**, never plaintext (`password_hash`, `refresh_tokens.token_hash`, `mfa_secrets.secret_encrypted`, `api_keys.key_hash`).

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    USERS ||--o{ ORGANIZATION_MEMBERS : "belongs to"
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : "granted via"
    ROLES ||--o{ ROLE_PERMISSIONS : has
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "included in"
    USERS ||--o{ USER_PERMISSIONS : "direct grant"
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ REFRESH_TOKENS : has
    USERS ||--o{ DEVICES : owns
    DEVICES ||--o{ SESSIONS : "used for"
    DEVICES ||--o{ REFRESH_TOKENS : "issued to"
    USERS ||--o{ OAUTH_ACCOUNTS : links
    USERS ||--o{ EMAIL_TOKENS : has
    USERS ||--o{ PASSWORD_RESET_TOKENS : has
    USERS ||--o{ AUDIT_LOGS : "actor/target"
    USERS ||--o{ ACTIVITY_LOGS : has
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ MFA_SECRETS : has
    USERS ||--o{ MFA_RECOVERY_CODES : has
    USERS ||--o{ API_KEYS : owns
    ORGANIZATIONS ||--o{ API_KEYS : scopes
    ORGANIZATIONS ||--o{ WEBHOOKS : configures
    ORGANIZATIONS ||--o{ IDENTITY_PROVIDERS : configures
    ORGANIZATIONS ||--o{ PASSWORD_POLICIES : configures
    ORGANIZATIONS ||--o{ SESSION_POLICIES : configures
    USERS ||--o{ LOGIN_ATTEMPTS : "attempted by"
```

## 2. Full DDL

```sql
-- =========================================================
-- TENANCY
-- =========================================================
CREATE TABLE organizations (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(150) NOT NULL,
  slug              VARCHAR(150) NOT NULL UNIQUE,
  plan              ENUM('free','pro','enterprise') NOT NULL DEFAULT 'free',
  status            ENUM('active','suspended') NOT NULL DEFAULT 'active',
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =========================================================
-- IDENTITY
-- =========================================================
CREATE TABLE users (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(150) NOT NULL,
  email             VARCHAR(255) NOT NULL UNIQUE,
  email_verified_at DATETIME NULL,
  pending_email     VARCHAR(255) NULL,              -- added post-design: holds the requested new address until its change_email token is confirmed
  password_hash     VARCHAR(255) NULL,             -- NULL allowed: social-only accounts
  phone             VARCHAR(30)  NULL,
  photo_url         VARCHAR(500) NULL,
  company           VARCHAR(150) NULL,
  timezone          VARCHAR(64)  NOT NULL DEFAULT 'UTC',
  locale            VARCHAR(10)  NOT NULL DEFAULT 'en',
  status            ENUM('pending_verification','active','suspended','locked') NOT NULL DEFAULT 'pending_verification',
  locked_until      DATETIME NULL,
  mfa_enabled       TINYINT(1) NOT NULL DEFAULT 0,
  perm_version      INT UNSIGNED NOT NULL DEFAULT 1, -- bumped on any role/permission change; embedded in JWT to detect stale claims
  last_login_at     DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        DATETIME NULL,
  INDEX idx_users_status (status),
  INDEX idx_users_deleted_at (deleted_at)
) ENGINE=InnoDB;

CREATE TABLE organization_members (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id   BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NOT NULL,
  is_primary        TINYINT(1) NOT NULL DEFAULT 1,
  joined_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_member (organization_id, user_id),
  CONSTRAINT fk_om_org  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_om_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- RBAC
-- =========================================================
CREATE TABLE roles (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id   BIGINT UNSIGNED NULL,           -- NULL = platform-level system role (e.g. Super Admin)
  name              VARCHAR(100) NOT NULL,          -- e.g. 'admin','manager','support','auditor','developer','user','guest'
  description       VARCHAR(255) NULL,
  is_system         TINYINT(1) NOT NULL DEFAULT 0,  -- system roles cannot be deleted/renamed via API
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_role_name_org (organization_id, name),
  CONSTRAINT fk_roles_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE permissions (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  key_name          VARCHAR(150) NOT NULL UNIQUE,   -- e.g. 'users:delete'
  resource          VARCHAR(75) NOT NULL,           -- e.g. 'users'
  action            VARCHAR(75) NOT NULL,           -- e.g. 'delete'
  description       VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE role_permissions (
  role_id           BIGINT UNSIGNED NOT NULL,
  permission_id     BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE user_roles (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  role_id           BIGINT UNSIGNED NOT NULL,
  organization_id   BIGINT UNSIGNED NULL,           -- NULL = platform-wide grant (Super Admin only, in practice)
  granted_by        BIGINT UNSIGNED NULL,           -- admin who assigned it
  granted_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_role_org (user_id, role_id, organization_id),
  CONSTRAINT fk_ur_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_org  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE user_permissions (          -- direct grant/deny override, bypasses role bundles for edge cases
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  permission_id     BIGINT UNSIGNED NOT NULL,
  organization_id   BIGINT UNSIGNED NULL,
  effect            ENUM('grant','deny') NOT NULL DEFAULT 'grant',
  UNIQUE KEY uq_user_perm_org (user_id, permission_id, organization_id),
  CONSTRAINT fk_up_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_up_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- SESSIONS / TOKENS / DEVICES
-- =========================================================
CREATE TABLE devices (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  fingerprint       VARCHAR(128) NOT NULL,
  label             VARCHAR(150) NULL,              -- "Chrome on macOS"
  user_agent        VARCHAR(500) NULL,
  first_seen_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_trusted        TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_device_user_fp (user_id, fingerprint),
  CONSTRAINT fk_devices_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE sessions (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  device_id         BIGINT UNSIGNED NOT NULL,
  ip_address        VARCHAR(45) NOT NULL,
  location          VARCHAR(150) NULL,              -- GeoIP resolved city/country
  is_active         TINYINT(1) NOT NULL DEFAULT 1,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_active_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at        DATETIME NOT NULL,
  CONSTRAINT fk_sessions_user   FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sessions_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  INDEX idx_sessions_user_active (user_id, is_active)
) ENGINE=InnoDB;

CREATE TABLE refresh_tokens (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  device_id         BIGINT UNSIGNED NOT NULL,
  session_id        BIGINT UNSIGNED NOT NULL,
  token_hash        CHAR(64) NOT NULL,              -- SHA-256 hex of the opaque token; raw value never stored
  family_id         CHAR(36) NOT NULL,              -- rotation family (UUID) — revoking the family kills every descendant
  used_at           DATETIME NULL,                  -- set the instant it's exchanged (single-use)
  revoked_at        DATETIME NULL,
  expires_at        DATETIME NOT NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refresh_hash (token_hash),
  INDEX idx_refresh_family (family_id),
  CONSTRAINT fk_rt_user    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_rt_device  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  CONSTRAINT fk_rt_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE login_attempts (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email             VARCHAR(255) NOT NULL,
  ip_address        VARCHAR(45) NOT NULL,
  success           TINYINT(1) NOT NULL,
  attempted_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_attempts_email_time (email, attempted_at),
  INDEX idx_attempts_ip_time (ip_address, attempted_at)
) ENGINE=InnoDB;

-- =========================================================
-- MFA
-- =========================================================
CREATE TABLE mfa_secrets (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL UNIQUE,
  secret_encrypted  VARBINARY(255) NOT NULL,        -- AES-256-GCM, app-level KMS key
  confirmed_at      DATETIME NULL,                  -- NULL until user proves first code
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mfa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE mfa_recovery_codes (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  code_hash         CHAR(64) NOT NULL,
  used_at           DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mfarc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- FEDERATION
-- =========================================================
CREATE TABLE oauth_accounts (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  provider          ENUM('google','github','microsoft','apple','linkedin','facebook') NOT NULL,
  provider_user_id  VARCHAR(255) NOT NULL,
  access_token_enc  VARBINARY(1024) NULL,
  refresh_token_enc VARBINARY(1024) NULL,
  linked_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_oauth_provider_user (provider, provider_user_id),
  CONSTRAINT fk_oauth_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE identity_providers (        -- admin-configurable OAuth/OIDC/SAML(later) connections per org
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id   BIGINT UNSIGNED NOT NULL,
  provider          VARCHAR(50) NOT NULL,
  client_id         VARCHAR(255) NULL,
  client_secret_enc VARBINARY(1024) NULL,
  scopes            VARCHAR(500) NULL,
  enabled           TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_idp_org_provider (organization_id, provider),
  CONSTRAINT fk_idp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- POLICY
-- =========================================================
CREATE TABLE password_policies (
  organization_id   BIGINT UNSIGNED PRIMARY KEY,
  min_length        TINYINT UNSIGNED NOT NULL DEFAULT 12,
  require_upper     TINYINT(1) NOT NULL DEFAULT 1,
  require_number    TINYINT(1) NOT NULL DEFAULT 1,
  require_symbol    TINYINT(1) NOT NULL DEFAULT 1,
  history_count     TINYINT UNSIGNED NOT NULL DEFAULT 5,
  max_age_days      SMALLINT UNSIGNED NULL,
  max_attempts      TINYINT UNSIGNED NOT NULL DEFAULT 5,
  lockout_minutes   SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  CONSTRAINT fk_pp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE session_policies (
  organization_id           BIGINT UNSIGNED PRIMARY KEY,
  access_token_ttl_minutes  SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  refresh_token_ttl_days    SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  idle_timeout_minutes      SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  concurrent_session_limit  TINYINT UNSIGNED NULL,
  CONSTRAINT fk_sp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Added during implementation — backs the Admin > Auth Settings page (global signup/social/
-- passwordless toggles + "require MFA for admin roles"), one row per organization.
CREATE TABLE auth_settings (
  organization_id           BIGINT UNSIGNED PRIMARY KEY,
  allow_signup              TINYINT(1) NOT NULL DEFAULT 1,
  allow_social_login        TINYINT(1) NOT NULL DEFAULT 1,
  allow_passwordless_login  TINYINT(1) NOT NULL DEFAULT 1,
  require_mfa_for_admins    TINYINT(1) NOT NULL DEFAULT 0,
  CONSTRAINT fk_as_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- LOGS (append-only — no UPDATE/DELETE grants at the DB-user level in production)
-- =========================================================
CREATE TABLE audit_logs (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id   BIGINT UNSIGNED NULL,
  actor_id          BIGINT UNSIGNED NULL,           -- NULL for system-initiated events
  action            VARCHAR(100) NOT NULL,          -- 'login.success','admin.user.delete', etc.
  target_type       VARCHAR(50) NULL,
  target_id         BIGINT UNSIGNED NULL,
  ip_address        VARCHAR(45) NULL,
  user_agent        VARCHAR(500) NULL,
  metadata          JSON NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_org_time (organization_id, created_at),
  INDEX idx_audit_actor (actor_id),
  INDEX idx_audit_action (action)
) ENGINE=InnoDB;

CREATE TABLE activity_logs (             -- user-facing "recent activity", lighter retention than audit_logs
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  event             VARCHAR(100) NOT NULL,
  ip_address        VARCHAR(45) NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_activity_user_time (user_id, created_at)
) ENGINE=InnoDB;

-- =========================================================
-- TOKENS (email verification / password reset — short-lived, single-use)
-- =========================================================
CREATE TABLE email_tokens (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  type              ENUM('verify_email','magic_link','otp','change_email') NOT NULL, -- change_email added post-design
  token_hash        CHAR(64) NOT NULL,
  expires_at        DATETIME NOT NULL,
  used_at           DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email_token_hash (token_hash),
  CONSTRAINT fk_et_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  token_hash        CHAR(64) NOT NULL,
  initiated_by_admin TINYINT(1) NOT NULL DEFAULT 0,
  expires_at        DATETIME NOT NULL,
  used_at           DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prt_hash (token_hash),
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- APPLICATIONS (added post-design — the tenant/application separation)
--
-- An Application is a tenant's own product that delegates sign-in to Nexus (Auth0's
-- "Application" concept). This is what distinguishes the two classes of person in the system:
--   * TENANT members  — registered with Nexus directly, own an organization, entitled to the
--                       admin console. No application_users rows.
--   * END USERS       — provisioned by an application's backend (POST /provision) into THAT
--                       application's organization with the plain `user` role. They can
--                       authenticate, but have no organization of their own and can never reach
--                       the Nexus admin console.
-- =========================================================
CREATE TABLE applications (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id    BIGINT UNSIGNED NOT NULL,
  name               VARCHAR(150) NOT NULL,
  client_id          VARCHAR(64) NOT NULL,
  client_secret_hash CHAR(64) NOT NULL,          -- SHA-256; the nxa_... secret is shown once at creation
  allowed_origins    VARCHAR(1000) NULL,
  enabled            TINYINT(1) NOT NULL DEFAULT 1,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_app_client_id (client_id),
  UNIQUE KEY uq_app_secret_hash (client_secret_hash),
  UNIQUE KEY uq_app_org_name (organization_id, name),
  CONSTRAINT fk_app_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE application_users (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  user_id        BIGINT UNSIGNED NOT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_app_user (application_id, user_id),
  CONSTRAINT fk_au_app  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_au_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- DEVELOPER / INTEGRATION SURFACE
-- =========================================================
CREATE TABLE api_keys (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id   BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NOT NULL,       -- creator/owner
  name              VARCHAR(150) NOT NULL,
  key_prefix        VARCHAR(12) NOT NULL,           -- shown in UI, e.g. 'nk_live_ab12'
  key_hash          CHAR(64) NOT NULL,              -- SHA-256 of the full key; full key shown once at creation
  scopes            VARCHAR(500) NOT NULL,
  last_used_at      DATETIME NULL,
  revoked_at        DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_api_key_hash (key_hash),
  CONSTRAINT fk_ak_org  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_ak_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE webhooks (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id   BIGINT UNSIGNED NOT NULL,
  url               VARCHAR(500) NOT NULL,
  events            JSON NOT NULL,                  -- ['user.created','login.success',...]
  secret_enc        VARBINARY(255) NOT NULL,        -- for HMAC signing of payloads
  enabled           TINYINT(1) NOT NULL DEFAULT 1,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wh_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE email_templates (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id   BIGINT UNSIGNED NULL,           -- NULL = platform default, overridable per-org
  type              VARCHAR(75) NOT NULL,           -- 'verify_email','password_reset','mfa_code',...
  subject           VARCHAR(255) NOT NULL,
  body_html         MEDIUMTEXT NOT NULL,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_template_org_type (organization_id, type)
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  channel           ENUM('email','sms','in_app') NOT NULL,
  type              VARCHAR(75) NOT NULL,
  status            ENUM('queued','sent','failed','read') NOT NULL DEFAULT 'queued',
  payload           JSON NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at           DATETIME NULL,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notif_user_status (user_id, status)
) ENGINE=InnoDB;
```

## 3. Redis Data Model (complements MySQL — not a replacement)

| Key pattern | Purpose | TTL |
|---|---|---|
| `session:{sessionId}` | Fast session read (mirrors `sessions` row) so hot-path requests skip MySQL | matches session expiry |
| `ratelimit:login:{ip or email}` | Token-bucket counters for login rate limiting | rolling window |
| `policy:{orgId}` | Cached `password_policies`/`session_policies` | invalidated on write |
| `mfa_pending:{mfaToken}` | Short-lived state between "password OK" and "MFA code OK" | 5 min |
| `oauth_state:{state}` | CSRF nonce for the OAuth redirect round-trip | 10 min |
| `perm_version:{userId}` | Fast check for stale JWT permission claims | matches `users.perm_version` |
