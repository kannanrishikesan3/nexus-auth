import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

/**
 * A registered passkey (WebAuthn credential).
 *
 * Nothing here is secret — a public key is public, which is the entire point. Unlike a password
 * hash or a TOTP seed, a breach of this table gives an attacker nothing they can authenticate with.
 * That is why passkeys are stored in the clear where mfa_secrets is encrypted.
 */
export interface WebauthnCredentialAttributes {
  id: number;
  userId: number;
  /** Base64url credential ID from the authenticator. Globally unique. */
  credentialId: string;
  /** Base64url COSE public key. */
  publicKey: string;
  /**
   * Authenticator's own counter. Some authenticators increment it per assertion; a value that goes
   * BACKWARDS means the credential has been cloned. Many modern passkeys (Apple/Google synced ones)
   * always report 0, which is legitimate — see the service for how both cases are handled.
   */
  signCount: number;
  /** e.g. "internal,hybrid" — lets the browser hint how to reach this credential next time. */
  transports: string | null;
  /** Authenticator model identifier. Useful for showing "iCloud Keychain" vs "YubiKey 5". */
  aaguid: string | null;
  /**
   * True when the credential is synced to a cloud keychain rather than bound to one device.
   * Matters for recovery advice: a device-bound key is lost with the device.
   */
  backedUp: boolean;
  /** True when the authenticator verified the user (biometric/PIN), not just presence. */
  userVerified: boolean;
  /** User-facing label, e.g. "MacBook Touch ID". */
  name: string;
  lastUsedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WebauthnCredentialCreationAttributes
  extends Optional<
    WebauthnCredentialAttributes,
    'id' | 'transports' | 'aaguid' | 'backedUp' | 'userVerified' | 'lastUsedAt' | 'signCount'
  > {}

export class WebauthnCredential
  extends Model<WebauthnCredentialAttributes, WebauthnCredentialCreationAttributes>
  implements WebauthnCredentialAttributes
{
  declare id: number;
  declare userId: number;
  declare credentialId: string;
  declare publicKey: string;
  declare signCount: number;
  declare transports: string | null;
  declare aaguid: string | null;
  declare backedUp: boolean;
  declare userVerified: boolean;
  declare name: string;
  declare lastUsedAt: Date | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WebauthnCredential.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    credentialId: { type: DataTypes.STRING(255), allowNull: false, unique: true, field: 'credential_id' },
    publicKey: { type: DataTypes.TEXT, allowNull: false, field: 'public_key' },
    signCount: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, field: 'sign_count' },
    transports: { type: DataTypes.STRING(100), allowNull: true },
    aaguid: { type: DataTypes.STRING(64), allowNull: true },
    backedUp: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'backed_up' },
    userVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'user_verified' },
    name: { type: DataTypes.STRING(120), allowNull: false, defaultValue: 'Passkey' },
    lastUsedAt: { type: DataTypes.DATE, allowNull: true, field: 'last_used_at' },
  },
  { sequelize, tableName: 'webauthn_credentials', modelName: 'WebauthnCredential' },
);
