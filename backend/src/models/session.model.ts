import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface SessionAttributes {
  id: number;
  userId: number;
  deviceId: number;
  ipAddress: string;
  location: string | null;
  isActive: boolean;
  createdAt?: Date;
  lastActiveAt: Date;
  expiresAt: Date;
}
export interface SessionCreationAttributes
  extends Optional<SessionAttributes, 'id' | 'location' | 'isActive' | 'createdAt' | 'lastActiveAt'> {}

export class Session extends Model<SessionAttributes, SessionCreationAttributes> implements SessionAttributes {
  declare id: number;
  declare userId: number;
  declare deviceId: number;
  declare ipAddress: string;
  declare location: string | null;
  declare isActive: boolean;
  declare readonly createdAt: Date;
  declare lastActiveAt: Date;
  declare expiresAt: Date;
}

Session.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    deviceId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'device_id' },
    ipAddress: { type: DataTypes.STRING(45), allowNull: false, field: 'ip_address' },
    location: { type: DataTypes.STRING(150), allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_active' },
    lastActiveAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'last_active_at' },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
  },
  {
    sequelize,
    tableName: 'sessions',
    modelName: 'Session',
    updatedAt: false,
    indexes: [{ fields: ['user_id', 'is_active'] }],
  },
);
