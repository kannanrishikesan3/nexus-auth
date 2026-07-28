import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface OrganizationMemberAttributes {
  id: number;
  organizationId: number;
  userId: number;
  isPrimary: boolean;
  joinedAt?: Date;
}
export interface OrganizationMemberCreationAttributes
  extends Optional<OrganizationMemberAttributes, 'id' | 'isPrimary' | 'joinedAt'> {}

export class OrganizationMember
  extends Model<OrganizationMemberAttributes, OrganizationMemberCreationAttributes>
  implements OrganizationMemberAttributes
{
  declare id: number;
  declare organizationId: number;
  declare userId: number;
  declare isPrimary: boolean;
  declare readonly joinedAt: Date;
}

OrganizationMember.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'organization_id' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    isPrimary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_primary' },
    joinedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'joined_at' },
  },
  {
    sequelize,
    tableName: 'organization_members',
    modelName: 'OrganizationMember',
    timestamps: false,
    indexes: [{ unique: true, fields: ['organization_id', 'user_id'] }],
  },
);
