import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface MfaRecoveryCodeAttributes {
  id: number;
  userId: number;
  codeHash: string;
  usedAt: Date | null;
  createdAt?: Date;
}
export interface MfaRecoveryCodeCreationAttributes
  extends Optional<MfaRecoveryCodeAttributes, 'id' | 'usedAt'> {}

export class MfaRecoveryCode
  extends Model<MfaRecoveryCodeAttributes, MfaRecoveryCodeCreationAttributes>
  implements MfaRecoveryCodeAttributes
{
  declare id: number;
  declare userId: number;
  declare codeHash: string;
  declare usedAt: Date | null;
  declare readonly createdAt: Date;
}

MfaRecoveryCode.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    codeHash: { type: DataTypes.CHAR(64), allowNull: false, field: 'code_hash' },
    usedAt: { type: DataTypes.DATE, allowNull: true, field: 'used_at' },
  },
  { sequelize, tableName: 'mfa_recovery_codes', modelName: 'MfaRecoveryCode', updatedAt: false },
);
