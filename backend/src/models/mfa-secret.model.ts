import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface MfaSecretAttributes {
  id: number;
  userId: number;
  secretEncrypted: string;
  confirmedAt: Date | null;
  createdAt?: Date;
}
export interface MfaSecretCreationAttributes extends Optional<MfaSecretAttributes, 'id' | 'confirmedAt'> {}

export class MfaSecret
  extends Model<MfaSecretAttributes, MfaSecretCreationAttributes>
  implements MfaSecretAttributes
{
  declare id: number;
  declare userId: number;
  declare secretEncrypted: string;
  declare confirmedAt: Date | null;
  declare readonly createdAt: Date;
}

MfaSecret.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true, field: 'user_id' },
    secretEncrypted: { type: DataTypes.BLOB, allowNull: false, field: 'secret_encrypted' },
    confirmedAt: { type: DataTypes.DATE, allowNull: true, field: 'confirmed_at' },
  },
  { sequelize, tableName: 'mfa_secrets', modelName: 'MfaSecret', updatedAt: false },
);
