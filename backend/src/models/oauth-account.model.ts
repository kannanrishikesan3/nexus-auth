import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export type OAuthProvider = 'google' | 'github' | 'microsoft' | 'apple' | 'linkedin' | 'facebook';

export interface OAuthAccountAttributes {
  id: number;
  userId: number;
  provider: OAuthProvider;
  providerUserId: string;
  accessTokenEnc: string | null;
  refreshTokenEnc: string | null;
  linkedAt?: Date;
}
export interface OAuthAccountCreationAttributes
  extends Optional<OAuthAccountAttributes, 'id' | 'accessTokenEnc' | 'refreshTokenEnc' | 'linkedAt'> {}

export class OAuthAccount
  extends Model<OAuthAccountAttributes, OAuthAccountCreationAttributes>
  implements OAuthAccountAttributes
{
  declare id: number;
  declare userId: number;
  declare provider: OAuthProvider;
  declare providerUserId: string;
  declare accessTokenEnc: string | null;
  declare refreshTokenEnc: string | null;
  declare readonly linkedAt: Date;
}

OAuthAccount.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    provider: {
      type: DataTypes.ENUM('google', 'github', 'microsoft', 'apple', 'linkedin', 'facebook'),
      allowNull: false,
    },
    providerUserId: { type: DataTypes.STRING(255), allowNull: false, field: 'provider_user_id' },
    accessTokenEnc: { type: DataTypes.BLOB, allowNull: true, field: 'access_token_enc' },
    refreshTokenEnc: { type: DataTypes.BLOB, allowNull: true, field: 'refresh_token_enc' },
    linkedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'linked_at' },
  },
  {
    sequelize,
    tableName: 'oauth_accounts',
    modelName: 'OAuthAccount',
    timestamps: false,
    indexes: [{ unique: true, fields: ['provider', 'provider_user_id'] }],
  },
);
