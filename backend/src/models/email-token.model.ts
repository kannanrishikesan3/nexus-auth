import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export type EmailTokenType = 'verify_email' | 'magic_link' | 'otp' | 'change_email';

export interface EmailTokenAttributes {
  id: number;
  userId: number;
  type: EmailTokenType;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt?: Date;
}
export interface EmailTokenCreationAttributes extends Optional<EmailTokenAttributes, 'id' | 'usedAt' | 'createdAt'> {}

export class EmailToken
  extends Model<EmailTokenAttributes, EmailTokenCreationAttributes>
  implements EmailTokenAttributes
{
  declare id: number;
  declare userId: number;
  declare type: EmailTokenType;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare usedAt: Date | null;
  declare readonly createdAt: Date;
}

EmailToken.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    type: { type: DataTypes.ENUM('verify_email', 'magic_link', 'otp', 'change_email'), allowNull: false },
    tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true, field: 'token_hash' },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
    usedAt: { type: DataTypes.DATE, allowNull: true, field: 'used_at' },
  },
  { sequelize, tableName: 'email_tokens', modelName: 'EmailToken', updatedAt: false },
);
