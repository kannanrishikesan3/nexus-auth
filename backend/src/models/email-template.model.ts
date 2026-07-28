import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface EmailTemplateAttributes {
  id: number;
  organizationId: number | null;
  type: string;
  subject: string;
  bodyHtml: string;
  updatedAt?: Date;
}
export interface EmailTemplateCreationAttributes
  extends Optional<EmailTemplateAttributes, 'id' | 'organizationId' | 'updatedAt'> {}

export class EmailTemplate
  extends Model<EmailTemplateAttributes, EmailTemplateCreationAttributes>
  implements EmailTemplateAttributes
{
  declare id: number;
  declare organizationId: number | null;
  declare type: string;
  declare subject: string;
  declare bodyHtml: string;
  declare readonly updatedAt: Date;
}

EmailTemplate.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'organization_id' },
    type: { type: DataTypes.STRING(75), allowNull: false },
    subject: { type: DataTypes.STRING(255), allowNull: false },
    bodyHtml: { type: DataTypes.TEXT('medium'), allowNull: false, field: 'body_html' },
  },
  {
    sequelize,
    tableName: 'email_templates',
    modelName: 'EmailTemplate',
    createdAt: false,
    indexes: [{ unique: true, fields: ['organization_id', 'type'] }],
  },
);
