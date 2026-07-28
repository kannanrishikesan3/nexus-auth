import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface PermissionAttributes {
  id: number;
  keyName: string;
  resource: string;
  action: string;
  description: string | null;
}
export interface PermissionCreationAttributes extends Optional<PermissionAttributes, 'id' | 'description'> {}

export class Permission
  extends Model<PermissionAttributes, PermissionCreationAttributes>
  implements PermissionAttributes
{
  declare id: number;
  declare keyName: string;
  declare resource: string;
  declare action: string;
  declare description: string | null;
}

Permission.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    keyName: { type: DataTypes.STRING(150), allowNull: false, unique: true, field: 'key_name' },
    resource: { type: DataTypes.STRING(75), allowNull: false },
    action: { type: DataTypes.STRING(75), allowNull: false },
    description: { type: DataTypes.STRING(255), allowNull: true },
  },
  { sequelize, tableName: 'permissions', modelName: 'Permission', timestamps: false },
);
