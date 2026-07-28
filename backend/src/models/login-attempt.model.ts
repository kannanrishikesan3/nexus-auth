import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface LoginAttemptAttributes {
  id: number;
  email: string;
  ipAddress: string;
  success: boolean;
  attemptedAt?: Date;
}
export interface LoginAttemptCreationAttributes extends Optional<LoginAttemptAttributes, 'id' | 'attemptedAt'> {}

export class LoginAttempt
  extends Model<LoginAttemptAttributes, LoginAttemptCreationAttributes>
  implements LoginAttemptAttributes
{
  declare id: number;
  declare email: string;
  declare ipAddress: string;
  declare success: boolean;
  declare readonly attemptedAt: Date;
}

LoginAttempt.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    email: { type: DataTypes.STRING(255), allowNull: false },
    ipAddress: { type: DataTypes.STRING(45), allowNull: false, field: 'ip_address' },
    success: { type: DataTypes.BOOLEAN, allowNull: false },
    attemptedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'attempted_at' },
  },
  {
    sequelize,
    tableName: 'login_attempts',
    modelName: 'LoginAttempt',
    timestamps: false,
    indexes: [{ fields: ['email', 'attempted_at'] }, { fields: ['ip_address', 'attempted_at'] }],
  },
);
