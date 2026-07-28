import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface SessionPolicyAttributes {
  organizationId: number;
  accessTokenTtlMinutes: number;
  refreshTokenTtlDays: number;
  idleTimeoutMinutes: number;
  concurrentSessionLimit: number | null;
}
export interface SessionPolicyCreationAttributes
  extends Optional<
    SessionPolicyAttributes,
    'accessTokenTtlMinutes' | 'refreshTokenTtlDays' | 'idleTimeoutMinutes' | 'concurrentSessionLimit'
  > {}

export class SessionPolicy
  extends Model<SessionPolicyAttributes, SessionPolicyCreationAttributes>
  implements SessionPolicyAttributes
{
  declare organizationId: number;
  declare accessTokenTtlMinutes: number;
  declare refreshTokenTtlDays: number;
  declare idleTimeoutMinutes: number;
  declare concurrentSessionLimit: number | null;
}

SessionPolicy.init(
  {
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, field: 'organization_id' },
    accessTokenTtlMinutes: {
      type: DataTypes.SMALLINT.UNSIGNED,
      allowNull: false,
      defaultValue: 15,
      field: 'access_token_ttl_minutes',
    },
    refreshTokenTtlDays: {
      type: DataTypes.SMALLINT.UNSIGNED,
      allowNull: false,
      defaultValue: 30,
      field: 'refresh_token_ttl_days',
    },
    idleTimeoutMinutes: {
      type: DataTypes.SMALLINT.UNSIGNED,
      allowNull: false,
      defaultValue: 60,
      field: 'idle_timeout_minutes',
    },
    concurrentSessionLimit: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: true,
      field: 'concurrent_session_limit',
    },
  },
  { sequelize, tableName: 'session_policies', modelName: 'SessionPolicy', timestamps: false },
);
