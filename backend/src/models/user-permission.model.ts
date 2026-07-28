import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export type PermissionEffect = 'grant' | 'deny';

export interface UserPermissionAttributes {
  id: number;
  userId: number;
  permissionId: number;
  organizationId: number | null;
  effect: PermissionEffect;
}
export interface UserPermissionCreationAttributes
  extends Optional<UserPermissionAttributes, 'id' | 'organizationId' | 'effect'> {}

export class UserPermission
  extends Model<UserPermissionAttributes, UserPermissionCreationAttributes>
  implements UserPermissionAttributes
{
  declare id: number;
  declare userId: number;
  declare permissionId: number;
  declare organizationId: number | null;
  declare effect: PermissionEffect;
}

UserPermission.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    permissionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'permission_id' },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'organization_id' },
    effect: { type: DataTypes.ENUM('grant', 'deny'), allowNull: false, defaultValue: 'grant' },
  },
  {
    sequelize,
    tableName: 'user_permissions',
    modelName: 'UserPermission',
    timestamps: false,
    indexes: [{ unique: true, fields: ['user_id', 'permission_id', 'organization_id'] }],
  },
);
