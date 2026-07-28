import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface PasswordPolicyAttributes {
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
export interface PasswordPolicyCreationAttributes
  extends Optional<
    PasswordPolicyAttributes,
    'minLength' | 'requireUpper' | 'requireNumber' | 'requireSymbol' | 'historyCount' | 'maxAgeDays' | 'maxAttempts' | 'lockoutMinutes'
  > {}

export class PasswordPolicy
  extends Model<PasswordPolicyAttributes, PasswordPolicyCreationAttributes>
  implements PasswordPolicyAttributes
{
  declare organizationId: number;
  declare minLength: number;
  declare requireUpper: boolean;
  declare requireNumber: boolean;
  declare requireSymbol: boolean;
  declare historyCount: number;
  declare maxAgeDays: number | null;
  declare maxAttempts: number;
  declare lockoutMinutes: number;
}

PasswordPolicy.init(
  {
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, field: 'organization_id' },
    minLength: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 12, field: 'min_length' },
    requireUpper: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'require_upper' },
    requireNumber: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'require_number' },
    requireSymbol: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'require_symbol' },
    historyCount: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 5, field: 'history_count' },
    maxAgeDays: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true, field: 'max_age_days' },
    maxAttempts: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 5, field: 'max_attempts' },
    lockoutMinutes: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 15, field: 'lockout_minutes' },
  },
  { sequelize, tableName: 'password_policies', modelName: 'PasswordPolicy', timestamps: false },
);
