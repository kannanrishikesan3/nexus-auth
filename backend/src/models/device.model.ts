import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface DeviceAttributes {
  id: number;
  userId: number;
  fingerprint: string;
  label: string | null;
  userAgent: string | null;
  firstSeenAt?: Date;
  lastSeenAt?: Date;
  isTrusted: boolean;
}
export interface DeviceCreationAttributes
  extends Optional<DeviceAttributes, 'id' | 'label' | 'userAgent' | 'firstSeenAt' | 'lastSeenAt' | 'isTrusted'> {}

export class Device extends Model<DeviceAttributes, DeviceCreationAttributes> implements DeviceAttributes {
  declare id: number;
  declare userId: number;
  declare fingerprint: string;
  declare label: string | null;
  declare userAgent: string | null;
  declare firstSeenAt: Date;
  declare lastSeenAt: Date;
  declare isTrusted: boolean;
}

Device.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    fingerprint: { type: DataTypes.STRING(128), allowNull: false },
    label: { type: DataTypes.STRING(150), allowNull: true },
    userAgent: { type: DataTypes.STRING(500), allowNull: true, field: 'user_agent' },
    firstSeenAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'first_seen_at' },
    lastSeenAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'last_seen_at' },
    isTrusted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_trusted' },
  },
  {
    sequelize,
    tableName: 'devices',
    modelName: 'Device',
    timestamps: false,
    indexes: [{ unique: true, fields: ['user_id', 'fingerprint'] }],
  },
);
