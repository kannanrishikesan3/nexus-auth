import { sequelize } from '@config/database';
import { Organization } from './organization.model';
import { User } from './user.model';
import { OrganizationMember } from './organization-member.model';
import { Role } from './role.model';
import { Permission } from './permission.model';
import { RolePermission } from './role-permission.model';
import { UserRole } from './user-role.model';
import { UserPermission } from './user-permission.model';
import { Device } from './device.model';
import { Session } from './session.model';
import { RefreshToken } from './refresh-token.model';
import { LoginAttempt } from './login-attempt.model';
import { MfaSecret } from './mfa-secret.model';
import { MfaRecoveryCode } from './mfa-recovery-code.model';
import { OAuthAccount } from './oauth-account.model';
import { IdentityProvider } from './identity-provider.model';
import { PasswordPolicy } from './password-policy.model';
import { SessionPolicy } from './session-policy.model';
import { AuthSettings } from './auth-settings.model';
import { Application } from './application.model';
import { ApplicationUser } from './application-user.model';
import { AuditLog } from './audit-log.model';
import { ActivityLog } from './activity-log.model';
import { EmailToken } from './email-token.model';
import { PasswordResetToken } from './password-reset-token.model';
import { ApiKey } from './api-key.model';
import { Webhook } from './webhook.model';
import { WebhookDelivery } from './webhook-delivery.model';
import { EmailTemplate } from './email-template.model';
import { Notification } from './notification.model';

// ---- Organization ----
Organization.hasMany(OrganizationMember, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
OrganizationMember.belongsTo(Organization, { foreignKey: 'organizationId' });

Organization.hasMany(Role, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
Role.belongsTo(Organization, { foreignKey: 'organizationId' });

Organization.hasMany(IdentityProvider, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
IdentityProvider.belongsTo(Organization, { foreignKey: 'organizationId' });

Organization.hasOne(PasswordPolicy, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
PasswordPolicy.belongsTo(Organization, { foreignKey: 'organizationId' });

Organization.hasOne(SessionPolicy, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
SessionPolicy.belongsTo(Organization, { foreignKey: 'organizationId' });

Organization.hasOne(AuthSettings, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
AuthSettings.belongsTo(Organization, { foreignKey: 'organizationId' });

// ---- Applications (a tenant's products that delegate auth to Nexus) ----
Organization.hasMany(Application, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
Application.belongsTo(Organization, { foreignKey: 'organizationId' });

Application.hasMany(ApplicationUser, { foreignKey: 'applicationId', onDelete: 'CASCADE' });
ApplicationUser.belongsTo(Application, { foreignKey: 'applicationId' });
User.hasMany(ApplicationUser, { foreignKey: 'userId', onDelete: 'CASCADE' });
ApplicationUser.belongsTo(User, { foreignKey: 'userId' });

Organization.hasMany(ApiKey, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
ApiKey.belongsTo(Organization, { foreignKey: 'organizationId' });

Organization.hasMany(Webhook, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
Webhook.belongsTo(Organization, { foreignKey: 'organizationId' });

Webhook.hasMany(WebhookDelivery, { foreignKey: 'webhookId', onDelete: 'CASCADE' });
WebhookDelivery.belongsTo(Webhook, { foreignKey: 'webhookId' });

// ---- User <-> Organization ----
User.hasMany(OrganizationMember, { foreignKey: 'userId', onDelete: 'CASCADE' });
OrganizationMember.belongsTo(User, { foreignKey: 'userId' });
User.belongsToMany(Organization, { through: OrganizationMember, foreignKey: 'userId', otherKey: 'organizationId' });
Organization.belongsToMany(User, { through: OrganizationMember, foreignKey: 'organizationId', otherKey: 'userId' });

// ---- RBAC ----
Role.belongsToMany(Permission, { through: RolePermission, foreignKey: 'roleId', otherKey: 'permissionId' });
Permission.belongsToMany(Role, { through: RolePermission, foreignKey: 'permissionId', otherKey: 'roleId' });

User.hasMany(UserRole, { foreignKey: 'userId', onDelete: 'CASCADE' });
UserRole.belongsTo(User, { foreignKey: 'userId' });
Role.hasMany(UserRole, { foreignKey: 'roleId', onDelete: 'CASCADE' });
UserRole.belongsTo(Role, { foreignKey: 'roleId' });
Organization.hasMany(UserRole, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
UserRole.belongsTo(Organization, { foreignKey: 'organizationId' });

User.hasMany(UserPermission, { foreignKey: 'userId', onDelete: 'CASCADE' });
UserPermission.belongsTo(User, { foreignKey: 'userId' });
Permission.hasMany(UserPermission, { foreignKey: 'permissionId', onDelete: 'CASCADE' });
UserPermission.belongsTo(Permission, { foreignKey: 'permissionId' });

// ---- Sessions / Tokens / Devices ----
User.hasMany(Device, { foreignKey: 'userId', onDelete: 'CASCADE' });
Device.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(Session, { foreignKey: 'userId', onDelete: 'CASCADE' });
Session.belongsTo(User, { foreignKey: 'userId' });
Device.hasMany(Session, { foreignKey: 'deviceId', onDelete: 'CASCADE' });
Session.belongsTo(Device, { foreignKey: 'deviceId' });

User.hasMany(RefreshToken, { foreignKey: 'userId', onDelete: 'CASCADE' });
RefreshToken.belongsTo(User, { foreignKey: 'userId' });
Device.hasMany(RefreshToken, { foreignKey: 'deviceId', onDelete: 'CASCADE' });
RefreshToken.belongsTo(Device, { foreignKey: 'deviceId' });
Session.hasMany(RefreshToken, { foreignKey: 'sessionId', onDelete: 'CASCADE' });
RefreshToken.belongsTo(Session, { foreignKey: 'sessionId' });

// ---- MFA ----
User.hasOne(MfaSecret, { foreignKey: 'userId', onDelete: 'CASCADE' });
MfaSecret.belongsTo(User, { foreignKey: 'userId' });
User.hasMany(MfaRecoveryCode, { foreignKey: 'userId', onDelete: 'CASCADE' });
MfaRecoveryCode.belongsTo(User, { foreignKey: 'userId' });

// ---- Federation ----
User.hasMany(OAuthAccount, { foreignKey: 'userId', onDelete: 'CASCADE' });
OAuthAccount.belongsTo(User, { foreignKey: 'userId' });

// ---- Tokens ----
User.hasMany(EmailToken, { foreignKey: 'userId', onDelete: 'CASCADE' });
EmailToken.belongsTo(User, { foreignKey: 'userId' });
User.hasMany(PasswordResetToken, { foreignKey: 'userId', onDelete: 'CASCADE' });
PasswordResetToken.belongsTo(User, { foreignKey: 'userId' });

// ---- Logs / Notifications / Developer surface ----
User.hasMany(AuditLog, { foreignKey: 'actorId' });
AuditLog.belongsTo(User, { foreignKey: 'actorId', as: 'actor' });
Organization.hasMany(AuditLog, { foreignKey: 'organizationId', onDelete: 'CASCADE' });
AuditLog.belongsTo(Organization, { foreignKey: 'organizationId' });

User.hasMany(ActivityLog, { foreignKey: 'userId', onDelete: 'CASCADE' });
ActivityLog.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(Notification, { foreignKey: 'userId', onDelete: 'CASCADE' });
Notification.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(ApiKey, { foreignKey: 'userId', onDelete: 'CASCADE' });
ApiKey.belongsTo(User, { foreignKey: 'userId' });

export {
  sequelize,
  Organization,
  User,
  OrganizationMember,
  Role,
  Permission,
  RolePermission,
  UserRole,
  UserPermission,
  Device,
  Session,
  RefreshToken,
  LoginAttempt,
  MfaSecret,
  MfaRecoveryCode,
  OAuthAccount,
  IdentityProvider,
  PasswordPolicy,
  SessionPolicy,
  AuthSettings,
  Application,
  ApplicationUser,
  AuditLog,
  ActivityLog,
  EmailToken,
  PasswordResetToken,
  ApiKey,
  Webhook,
  WebhookDelivery,
  EmailTemplate,
  Notification,
};

export * from './webauthn-credential.model';
