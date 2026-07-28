import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export type NotificationChannel = 'email' | 'sms' | 'in_app';
export type NotificationStatus = 'queued' | 'sent' | 'failed' | 'read';

export interface NotificationAttributes {
  id: number;
  userId: number;
  channel: NotificationChannel;
  type: string;
  status: NotificationStatus;
  payload: Record<string, unknown> | null;
  createdAt?: Date;
  readAt: Date | null;
}
export interface NotificationCreationAttributes
  extends Optional<NotificationAttributes, 'id' | 'status' | 'payload' | 'createdAt' | 'readAt'> {}

export class Notification
  extends Model<NotificationAttributes, NotificationCreationAttributes>
  implements NotificationAttributes
{
  declare id: number;
  declare userId: number;
  declare channel: NotificationChannel;
  declare type: string;
  declare status: NotificationStatus;
  declare payload: Record<string, unknown> | null;
  declare readonly createdAt: Date;
  declare readAt: Date | null;
}

Notification.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    channel: { type: DataTypes.ENUM('email', 'sms', 'in_app'), allowNull: false },
    type: { type: DataTypes.STRING(75), allowNull: false },
    status: { type: DataTypes.ENUM('queued', 'sent', 'failed', 'read'), allowNull: false, defaultValue: 'queued' },
    payload: { type: DataTypes.JSON, allowNull: true },
    readAt: { type: DataTypes.DATE, allowNull: true, field: 'read_at' },
  },
  {
    sequelize,
    tableName: 'notifications',
    modelName: 'Notification',
    updatedAt: false,
    indexes: [{ fields: ['user_id', 'status'] }],
  },
);
