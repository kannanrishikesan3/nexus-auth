import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface RoleAttributes {
  id: number;
  organizationId: number | null;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt?: Date;
}
export interface RoleCreationAttributes
  extends Optional<RoleAttributes, 'id' | 'organizationId' | 'description' | 'isSystem'> {}

export class Role extends Model<RoleAttributes, RoleCreationAttributes> implements RoleAttributes {
  declare id: number;
  declare organizationId: number | null;
  declare name: string;
  declare description: string | null;
  declare isSystem: boolean;
  declare readonly createdAt: Date;
}

Role.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'organization_id' },
    name: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.STRING(255), allowNull: true },
    isSystem: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_system' },
  },
  {
    sequelize,
    tableName: 'roles',
    modelName: 'Role',
    updatedAt: false,
    indexes: [{ unique: true, fields: ['organization_id', 'name'] }],
  },
);
