import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface ApplicationUserAttributes {
  id: number;
  applicationId: number;
  userId: number;
  createdAt?: Date;
}
export interface ApplicationUserCreationAttributes extends Optional<ApplicationUserAttributes, 'id' | 'createdAt'> {}

export class ApplicationUser
  extends Model<ApplicationUserAttributes, ApplicationUserCreationAttributes>
  implements ApplicationUserAttributes
{
  declare id: number;
  declare applicationId: number;
  declare userId: number;
  declare readonly createdAt: Date;
}

ApplicationUser.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    applicationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'application_id' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
  },
  {
    sequelize,
    tableName: 'application_users',
    modelName: 'ApplicationUser',
    updatedAt: false,
    indexes: [{ unique: true, fields: ['application_id', 'user_id'] }],
  },
);
