import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface UserRoleAttributes {
  id: number;
  userId: number;
  roleId: number;
  organizationId: number | null;
  grantedBy: number | null;
  grantedAt?: Date;
}
export interface UserRoleCreationAttributes
  extends Optional<UserRoleAttributes, 'id' | 'organizationId' | 'grantedBy' | 'grantedAt'> {}

export class UserRole extends Model<UserRoleAttributes, UserRoleCreationAttributes> implements UserRoleAttributes {
  declare id: number;
  declare userId: number;
  declare roleId: number;
  declare organizationId: number | null;
  declare grantedBy: number | null;
  declare readonly grantedAt: Date;
}

UserRole.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    roleId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'role_id' },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'organization_id' },
    grantedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'granted_by' },
    grantedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'granted_at' },
  },
  {
    sequelize,
    tableName: 'user_roles',
    modelName: 'UserRole',
    timestamps: false,
    indexes: [{ unique: true, fields: ['user_id', 'role_id', 'organization_id'] }],
  },
);
