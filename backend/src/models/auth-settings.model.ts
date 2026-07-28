import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface AuthSettingsAttributes {
  organizationId: number;
  allowSignup: boolean;
  allowSocialLogin: boolean;
  allowPasswordlessLogin: boolean;
  requireMfaForAdmins: boolean;
}
export interface AuthSettingsCreationAttributes
  extends Optional<AuthSettingsAttributes, 'allowSignup' | 'allowSocialLogin' | 'allowPasswordlessLogin' | 'requireMfaForAdmins'> {}

export class AuthSettings
  extends Model<AuthSettingsAttributes, AuthSettingsCreationAttributes>
  implements AuthSettingsAttributes
{
  declare organizationId: number;
  declare allowSignup: boolean;
  declare allowSocialLogin: boolean;
  declare allowPasswordlessLogin: boolean;
  declare requireMfaForAdmins: boolean;
}

AuthSettings.init(
  {
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, field: 'organization_id' },
    allowSignup: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'allow_signup' },
    allowSocialLogin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'allow_social_login' },
    allowPasswordlessLogin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'allow_passwordless_login' },
    requireMfaForAdmins: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'require_mfa_for_admins' },
  },
  { sequelize, tableName: 'auth_settings', modelName: 'AuthSettings', timestamps: false },
);
