import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface AuditLogAttributes {
  id: number;
  organizationId: number | null;
  actorId: number | null;
  action: string;
  targetType: string | null;
  targetId: number | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt?: Date;
}
export interface AuditLogCreationAttributes
  extends Optional<
    AuditLogAttributes,
    'id' | 'organizationId' | 'actorId' | 'targetType' | 'targetId' | 'ipAddress' | 'userAgent' | 'metadata' | 'createdAt'
  > {}

export class AuditLog extends Model<AuditLogAttributes, AuditLogCreationAttributes> implements AuditLogAttributes {
  declare id: number;
  declare organizationId: number | null;
  declare actorId: number | null;
  declare action: string;
  declare targetType: string | null;
  declare targetId: number | null;
  declare ipAddress: string | null;
  declare userAgent: string | null;
  declare metadata: Record<string, unknown> | null;
  declare readonly createdAt: Date;
}

AuditLog.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'organization_id' },
    actorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'actor_id' },
    action: { type: DataTypes.STRING(100), allowNull: false },
    targetType: { type: DataTypes.STRING(50), allowNull: true, field: 'target_type' },
    targetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'target_id' },
    ipAddress: { type: DataTypes.STRING(45), allowNull: true, field: 'ip_address' },
    userAgent: { type: DataTypes.STRING(500), allowNull: true, field: 'user_agent' },
    metadata: { type: DataTypes.JSON, allowNull: true },
  },
  {
    sequelize,
    tableName: 'audit_logs',
    modelName: 'AuditLog',
    updatedAt: false,
    indexes: [{ fields: ['organization_id', 'created_at'] }, { fields: ['actor_id'] }, { fields: ['action'] }],
  },
);
