import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface ActivityLogAttributes {
  id: number;
  userId: number;
  event: string;
  ipAddress: string | null;
  createdAt?: Date;
}
export interface ActivityLogCreationAttributes extends Optional<ActivityLogAttributes, 'id' | 'ipAddress' | 'createdAt'> {}

export class ActivityLog
  extends Model<ActivityLogAttributes, ActivityLogCreationAttributes>
  implements ActivityLogAttributes
{
  declare id: number;
  declare userId: number;
  declare event: string;
  declare ipAddress: string | null;
  declare readonly createdAt: Date;
}

ActivityLog.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    event: { type: DataTypes.STRING(100), allowNull: false },
    ipAddress: { type: DataTypes.STRING(45), allowNull: true, field: 'ip_address' },
  },
  {
    sequelize,
    tableName: 'activity_logs',
    modelName: 'ActivityLog',
    updatedAt: false,
    indexes: [{ fields: ['user_id', 'created_at'] }],
  },
);
