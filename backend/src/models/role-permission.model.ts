import { DataTypes, Model } from 'sequelize';
import { sequelize } from '@config/database';

export interface RolePermissionAttributes {
  roleId: number;
  permissionId: number;
}

export class RolePermission extends Model<RolePermissionAttributes> implements RolePermissionAttributes {
  declare roleId: number;
  declare permissionId: number;
}

RolePermission.init(
  {
    roleId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'role_id', primaryKey: true },
    permissionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'permission_id', primaryKey: true },
  },
  { sequelize, tableName: 'role_permissions', modelName: 'RolePermission', timestamps: false },
);
