import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface RefreshTokenAttributes {
  id: number;
  userId: number;
  deviceId: number;
  sessionId: number;
  tokenHash: string;
  familyId: string;
  usedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
  createdAt?: Date;
}
export interface RefreshTokenCreationAttributes
  extends Optional<RefreshTokenAttributes, 'id' | 'usedAt' | 'revokedAt' | 'createdAt'> {}

export class RefreshToken
  extends Model<RefreshTokenAttributes, RefreshTokenCreationAttributes>
  implements RefreshTokenAttributes
{
  declare id: number;
  declare userId: number;
  declare deviceId: number;
  declare sessionId: number;
  declare tokenHash: string;
  declare familyId: string;
  declare usedAt: Date | null;
  declare revokedAt: Date | null;
  declare expiresAt: Date;
  declare readonly createdAt: Date;
}

RefreshToken.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    deviceId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'device_id' },
    sessionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'session_id' },
    tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true, field: 'token_hash' },
    familyId: { type: DataTypes.CHAR(36), allowNull: false, field: 'family_id' },
    usedAt: { type: DataTypes.DATE, allowNull: true, field: 'used_at' },
    revokedAt: { type: DataTypes.DATE, allowNull: true, field: 'revoked_at' },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
  },
  {
    sequelize,
    tableName: 'refresh_tokens',
    modelName: 'RefreshToken',
    updatedAt: false,
    indexes: [{ fields: ['family_id'] }],
  },
);
