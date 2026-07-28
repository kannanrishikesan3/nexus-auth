import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface ApiKeyAttributes {
  id: number;
  organizationId: number;
  userId: number;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt?: Date;
}
export interface ApiKeyCreationAttributes
  extends Optional<ApiKeyAttributes, 'id' | 'lastUsedAt' | 'revokedAt' | 'createdAt'> {}

export class ApiKey extends Model<ApiKeyAttributes, ApiKeyCreationAttributes> implements ApiKeyAttributes {
  declare id: number;
  declare organizationId: number;
  declare userId: number;
  declare name: string;
  declare keyPrefix: string;
  declare keyHash: string;
  declare scopes: string;
  declare lastUsedAt: Date | null;
  declare revokedAt: Date | null;
  declare readonly createdAt: Date;
}

ApiKey.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'organization_id' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    name: { type: DataTypes.STRING(150), allowNull: false },
    keyPrefix: { type: DataTypes.STRING(12), allowNull: false, field: 'key_prefix' },
    keyHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true, field: 'key_hash' },
    scopes: { type: DataTypes.STRING(500), allowNull: false },
    lastUsedAt: { type: DataTypes.DATE, allowNull: true, field: 'last_used_at' },
    revokedAt: { type: DataTypes.DATE, allowNull: true, field: 'revoked_at' },
  },
  { sequelize, tableName: 'api_keys', modelName: 'ApiKey', updatedAt: false },
);
