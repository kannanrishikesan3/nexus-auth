import { User } from '@models/user.model';

/** Shape returned to clients — never leaks passwordHash or perm_version internals. */
export interface PublicUser {
  id: number;
  name: string;
  email: string;
  pendingEmail: string | null;
  emailVerified: boolean;
  phone: string | null;
  photoUrl: string | null;
  company: string | null;
  timezone: string;
  locale: string;
  status: string;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    pendingEmail: user.pendingEmail,
    emailVerified: user.emailVerifiedAt !== null,
    phone: user.phone,
    photoUrl: user.photoUrl,
    company: user.company,
    timezone: user.timezone,
    locale: user.locale,
    status: user.status,
    mfaEnabled: user.mfaEnabled,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}
