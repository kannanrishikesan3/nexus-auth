import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface WebhookDeliveryAttributes {
  id: number;
  webhookId: number;
  event: string;
  attempt: number;
  success: boolean;
  statusCode: number | null;
  error: string | null;
  durationMs: number | null;
  payload: Record<string, unknown> | null;
  createdAt?: Date;
}
export interface WebhookDeliveryCreationAttributes
  extends Optional<
    WebhookDeliveryAttributes,
    'id' | 'attempt' | 'success' | 'statusCode' | 'error' | 'durationMs' | 'payload' | 'createdAt'
  > {}

export class WebhookDelivery
  extends Model<WebhookDeliveryAttributes, WebhookDeliveryCreationAttributes>
  implements WebhookDeliveryAttributes
{
  declare id: number;
  declare webhookId: number;
  declare event: string;
  declare attempt: number;
  declare success: boolean;
  declare statusCode: number | null;
  declare error: string | null;
  declare durationMs: number | null;
  declare payload: Record<string, unknown> | null;
  declare readonly createdAt: Date;
}

WebhookDelivery.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    webhookId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'webhook_id' },
    event: { type: DataTypes.STRING(100), allowNull: false },
    attempt: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 1 },
    success: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    statusCode: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true, field: 'status_code' },
    error: { type: DataTypes.STRING(500), allowNull: true },
    durationMs: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, field: 'duration_ms' },
    payload: { type: DataTypes.JSON, allowNull: true },
  },
  { sequelize, tableName: 'webhook_deliveries', modelName: 'WebhookDelivery', updatedAt: false },
);
