import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export type OrgPlan = 'free' | 'pro' | 'enterprise';
export type OrgStatus = 'active' | 'suspended';

export interface OrganizationAttributes {
  id: number;
  name: string;
  slug: string;
  plan: OrgPlan;
  status: OrgStatus;
  createdAt?: Date;
  updatedAt?: Date;
}
export interface OrganizationCreationAttributes
  extends Optional<OrganizationAttributes, 'id' | 'plan' | 'status'> {}

export class Organization
  extends Model<OrganizationAttributes, OrganizationCreationAttributes>
  implements OrganizationAttributes
{
  declare id: number;
  declare name: string;
  declare slug: string;
  declare plan: OrgPlan;
  declare status: OrgStatus;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Organization.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(150), allowNull: false },
    slug: { type: DataTypes.STRING(150), allowNull: false, unique: true },
    plan: { type: DataTypes.ENUM('free', 'pro', 'enterprise'), allowNull: false, defaultValue: 'free' },
    status: { type: DataTypes.ENUM('active', 'suspended'), allowNull: false, defaultValue: 'active' },
  },
  { sequelize, tableName: 'organizations', modelName: 'Organization' },
);
