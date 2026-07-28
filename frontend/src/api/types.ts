export interface PublicUser {
  id: number;
  name: string;
  email: string;
  pendingEmail: string | null;
  emailVerified: boolean;
  phone: string | null;
  photoUrl: string | null;
  company: string | null;
  timezone: string;
  locale: string;
  status: 'pending_verification' | 'active' | 'suspended' | 'locked';
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CurrentUser extends PublicUser {
  roles: string[];
  permissions: string[];
  /** 'end_user' = belongs to a customer's application, not to Nexus itself — no dashboard access. */
  accountType: 'tenant' | 'end_user';
  /**
   * True when this organization's "Require MFA for admin roles" setting applies to this user and
   * they haven't enrolled yet. Everything except MFA setup is withheld until they do.
   */
  mfaEnrollmentRequired: boolean;
}

export interface ApplicationRow {
  id: number;
  organizationId: number;
  name: string;
  clientId: string;
  allowedOrigins: string | null;
  enabled: boolean;
  createdAt: string;
  endUserCount?: number;
}

export interface ApplicationCreated {
  id: number;
  name: string;
  clientId: string;
  clientSecret: string;
  enabled: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number };
}

export interface Organization {
  id: number;
  name: string;
  slug: string;
  plan: 'free' | 'pro' | 'enterprise';
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface Permission {
  id: number;
  keyName: string;
  resource: string;
  action: string;
  description: string | null;
}

export interface Role {
  id: number;
  organizationId: number | null;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: string;
  Permissions?: Permission[];
}

export interface SessionRow {
  id: number;
  ipAddress: string;
  location: string | null;
  device: { label: string | null; isTrusted: boolean } | null;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface DeviceRow {
  id: number;
  fingerprint: string;
  label: string | null;
  userAgent: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  isTrusted: boolean;
}

export interface AuditLogRow {
  id: number;
  organizationId: number | null;
  actorId: number | null;
  action: string;
  targetType: string | null;
  targetId: number | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ActivityLogRow {
  id: number;
  userId: number;
  event: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface NotificationRow {
  id: number;
  userId: number;
  channel: 'email' | 'sms' | 'in_app';
  type: string;
  status: 'queued' | 'sent' | 'failed' | 'read';
  payload: Record<string, unknown> | null;
  createdAt: string;
  readAt: string | null;
}

export interface ApiKeyRow {
  id: number;
  organizationId: number;
  userId: number;
  name: string;
  keyPrefix: string;
  scopes: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface ApiKeyCreated extends ApiKeyRow {
  fullKey: string;
}

export interface WebhookRow {
  id: number;
  organizationId: number;
  url: string;
  events: string[];
  enabled: boolean;
  createdAt: string;
}

export interface WebhookCreated extends WebhookRow {
  secret: string;
}

export interface EmailTemplateRow {
  id: number;
  organizationId: number | null;
  type: string;
  subject: string;
  bodyHtml: string;
  updatedAt: string;
}

export interface PasswordPolicy {
  organizationId: number;
  minLength: number;
  requireUpper: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  historyCount: number;
  maxAgeDays: number | null;
  maxAttempts: number;
  lockoutMinutes: number;
}

export interface SessionPolicy {
  organizationId: number;
  accessTokenTtlMinutes: number;
  refreshTokenTtlDays: number;
  idleTimeoutMinutes: number;
  concurrentSessionLimit: number | null;
}

export interface IdentityProviderRow {
  id: number;
  organizationId: number;
  provider: 'google' | 'github' | 'microsoft' | 'apple' | 'linkedin' | 'facebook';
  clientId: string | null;
  scopes: string | null;
  enabled: boolean;
}

export interface AuthSettingsData {
  organizationId: number;
  allowSignup: boolean;
  allowSocialLogin: boolean;
  allowPasswordlessLogin: boolean;
  requireMfaForAdmins: boolean;
}

export interface AnalyticsSummary {
  totalUsers: number;
  activeUsers: number;
  mfaAdoptionRate: number;
  signupsLast30Days: number;
  loginsLast30Days: number;
}
