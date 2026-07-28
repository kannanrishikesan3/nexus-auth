import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export interface IdentityProviderAttributes {
  id: number;
  organizationId: number;
  provider: string;
  clientId: string | null;
  clientSecretEnc: string | null;
  scopes: string | null;
  enabled: boolean;
}
export interface IdentityProviderCreationAttributes
  extends Optional<IdentityProviderAttributes, 'id' | 'clientId' | 'clientSecretEnc' | 'scopes' | 'enabled'> {}

export class IdentityProvider
  extends Model<IdentityProviderAttributes, IdentityProviderCreationAttributes>
  implements IdentityProviderAttributes
{
  declare id: number;
  declare organizationId: number;
  declare provider: string;
  declare clientId: string | null;
  declare clientSecretEnc: string | null;
  declare scopes: string | null;
  declare enabled: boolean;
}

IdentityProvider.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'organization_id' },
    provider: { type: DataTypes.STRING(50), allowNull: false },
    clientId: { type: DataTypes.STRING(255), allowNull: true, field: 'client_id' },
    clientSecretEnc: { type: DataTypes.BLOB, allowNull: true, field: 'client_secret_enc' },
    scopes: { type: DataTypes.STRING(500), allowNull: true },
    enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  {
    sequelize,
    tableName: 'identity_providers',
    modelName: 'IdentityProvider',
    timestamps: false,
    indexes: [{ unique: true, fields: ['organization_id', 'provider'] }],
  },
);
