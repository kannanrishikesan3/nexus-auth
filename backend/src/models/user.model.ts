import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '@config/database';

export type UserStatus = 'pending_verification' | 'active' | 'suspended' | 'locked';

export interface UserAttributes {
  id: number;
  name: string;
  email: string;
  emailVerifiedAt: Date | null;
  pendingEmail: string | null;
  passwordHash: string | null;
  phone: string | null;
  photoUrl: string | null;
  company: string | null;
  timezone: string;
  locale: string;
  status: UserStatus;
  lockedUntil: Date | null;
  mfaEnabled: boolean;
  permVersion: number;
  lastLoginAt: Date | null;
  deletedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}
export interface UserCreationAttributes
  extends Optional<
    UserAttributes,
    | 'id'
    | 'emailVerifiedAt'
    | 'pendingEmail'
    | 'passwordHash'
    | 'phone'
    | 'photoUrl'
    | 'company'
    | 'timezone'
    | 'locale'
    | 'status'
    | 'lockedUntil'
    | 'mfaEnabled'
    | 'permVersion'
    | 'lastLoginAt'
    | 'deletedAt'
  > {}

export class User extends Model<UserAttributes, UserCreationAttributes> implements UserAttributes {
  declare id: number;
  declare name: string;
  declare email: string;
  declare emailVerifiedAt: Date | null;
  declare pendingEmail: string | null;
  declare passwordHash: string | null;
  declare phone: string | null;
  declare photoUrl: string | null;
  declare company: string | null;
  declare timezone: string;
  declare locale: string;
  declare status: UserStatus;
  declare lockedUntil: Date | null;
  declare mfaEnabled: boolean;
  declare permVersion: number;
  declare lastLoginAt: Date | null;
  declare deletedAt: Date | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

User.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(150), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true, validate: { isEmail: true } },
    emailVerifiedAt: { type: DataTypes.DATE, allowNull: true, field: 'email_verified_at' },
    pendingEmail: { type: DataTypes.STRING(255), allowNull: true, field: 'pending_email' },
    passwordHash: { type: DataTypes.STRING(255), allowNull: true, field: 'password_hash' },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    photoUrl: { type: DataTypes.STRING(500), allowNull: true, field: 'photo_url' },
    company: { type: DataTypes.STRING(150), allowNull: true },
    timezone: { type: DataTypes.STRING(64), allowNull: false, defaultValue: 'UTC' },
    locale: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'en' },
    status: {
      type: DataTypes.ENUM('pending_verification', 'active', 'suspended', 'locked'),
      allowNull: false,
      defaultValue: 'pending_verification',
    },
    lockedUntil: { type: DataTypes.DATE, allowNull: true, field: 'locked_until' },
    mfaEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'mfa_enabled' },
    permVersion: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1, field: 'perm_version' },
    lastLoginAt: { type: DataTypes.DATE, allowNull: true, field: 'last_login_at' },
    deletedAt: { type: DataTypes.DATE, allowNull: true, field: 'deleted_at' },
  },
  {
    sequelize,
    tableName: 'users',
    modelName: 'User',
    paranoid: false, // soft-delete handled explicitly via deletedAt + query scopes, not Sequelize paranoid mode
    defaultScope: { where: { deletedAt: null } },
    scopes: { withDeleted: {} },
  },
);
