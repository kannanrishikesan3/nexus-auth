import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface PasswordResetTokenAttributes {
  id: number;
  userId: number;
  tokenHash: string;
  initiatedByAdmin: boolean;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt?: Date;
}
export interface PasswordResetTokenCreationAttributes
  extends Optional<PasswordResetTokenAttributes, 'id' | 'initiatedByAdmin' | 'usedAt' | 'createdAt'> {}

export class PasswordResetToken
  extends Model<PasswordResetTokenAttributes, PasswordResetTokenCreationAttributes>
  implements PasswordResetTokenAttributes
{
  declare id: number;
  declare userId: number;
  declare tokenHash: string;
  declare initiatedByAdmin: boolean;
  declare expiresAt: Date;
  declare usedAt: Date | null;
  declare readonly createdAt: Date;
}

PasswordResetToken.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true, field: 'token_hash' },
    initiatedByAdmin: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'initiated_by_admin',
    },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
    usedAt: { type: DataTypes.DATE, allowNull: true, field: 'used_at' },
  },
  { sequelize, tableName: 'password_reset_tokens', modelName: 'PasswordResetToken', updatedAt: false },
);
