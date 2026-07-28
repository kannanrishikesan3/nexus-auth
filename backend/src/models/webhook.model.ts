import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface WebhookAttributes {
  id: number;
  organizationId: number;
  url: string;
  events: string[];
  secretEnc: string;
  enabled: boolean;
  createdAt?: Date;
}
export interface WebhookCreationAttributes extends Optional<WebhookAttributes, 'id' | 'enabled' | 'createdAt'> {}

export class Webhook extends Model<WebhookAttributes, WebhookCreationAttributes> implements WebhookAttributes {
  declare id: number;
  declare organizationId: number;
  declare url: string;
  declare events: string[];
  declare secretEnc: string;
  declare enabled: boolean;
  declare readonly createdAt: Date;
}

Webhook.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'organization_id' },
    url: { type: DataTypes.STRING(500), allowNull: false },
    events: { type: DataTypes.JSON, allowNull: false },
    secretEnc: { type: DataTypes.BLOB, allowNull: false, field: 'secret_enc' },
    enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { sequelize, tableName: 'webhooks', modelName: 'Webhook', updatedAt: false },
);
