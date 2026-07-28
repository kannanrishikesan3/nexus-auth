import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface ApplicationAttributes {
  id: number;
  organizationId: number;
  name: string;
  clientId: string;
  clientSecretHash: string;
  /**
   * The secret being retired, still accepted until previousSecretExpiresAt. Rotation used to be
   * instant with no overlap, so the moment an admin clicked Rotate every call from that product
   * started failing — including ones with no visible error path, like background provisioning.
   */
  previousClientSecretHash: string | null;
  previousSecretExpiresAt: Date | null;
  allowedOrigins: string | null;
  enabled: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
export interface ApplicationCreationAttributes
  extends Optional<
    ApplicationAttributes,
    'id' | 'allowedOrigins' | 'enabled' | 'previousClientSecretHash' | 'previousSecretExpiresAt'
  > {}

export class Application
  extends Model<ApplicationAttributes, ApplicationCreationAttributes>
  implements ApplicationAttributes
{
  declare id: number;
  declare organizationId: number;
  declare name: string;
  declare clientId: string;
  declare clientSecretHash: string;
  declare previousClientSecretHash: string | null;
  declare previousSecretExpiresAt: Date | null;
  declare allowedOrigins: string | null;
  declare enabled: boolean;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Application.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'organization_id' },
    name: { type: DataTypes.STRING(150), allowNull: false },
    clientId: { type: DataTypes.STRING(64), allowNull: false, unique: true, field: 'client_id' },
    clientSecretHash: { type: DataTypes.CHAR(64), allowNull: false, field: 'client_secret_hash' },
    previousClientSecretHash: { type: DataTypes.CHAR(64), allowNull: true, field: 'previous_client_secret_hash' },
    previousSecretExpiresAt: { type: DataTypes.DATE, allowNull: true, field: 'previous_secret_expires_at' },
    allowedOrigins: { type: DataTypes.STRING(1000), allowNull: true, field: 'allowed_origins' },
    enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { sequelize, tableName: 'applications', modelName: 'Application' },
);
