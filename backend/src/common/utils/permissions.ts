import { Op } from 'sequelize';
import { Role } from '@models/role.model';
import { Permission } from '@models/permission.model';
import { UserRole } from '@models/user-role.model';
import { UserPermission } from '@models/user-permission.model';
import { User } from '@models/user.model';
import { redis } from '@config/redis';

export interface ResolvedAuthorization {
  roles: string[];
  perms: string[];
}

/**
 * Flattens a user's effective roles + permissions for a given organization into the shape
 * embedded in the JWT: platform-level grants (organizationId IS NULL, e.g. Super Admin) always
 * apply; org-scoped grants apply only when they match the org the user is currently acting in.
 * Direct user_permissions overrides are applied last — 'deny' always wins over any role grant.
 */
export async function resolveAuthorization(userId: number, orgId: number | null): Promise<ResolvedAuthorization> {
  const userRoles = await UserRole.findAll({
    where: { userId, organizationId: { [Op.or]: [null, orgId] } },
    include: [{ model: Role, include: [Permission] }],
  });

  const roleNames = new Set<string>();
  const permSet = new Set<string>();

  for (const ur of userRoles) {
    const role = (ur as any).Role as Role & { Permissions?: Permission[] };
    if (!role) continue;
    roleNames.add(role.name);
    for (const perm of role.Permissions ?? []) permSet.add(perm.keyName);
  }

  const directGrants = await UserPermission.findAll({
    where: { userId, organizationId: { [Op.or]: [null, orgId] } },
    include: [Permission],
  });
  for (const grant of directGrants) {
    const perm = (grant as any).Permission as Permission;
    if (!perm) continue;
    if (grant.effect === 'grant') permSet.add(perm.keyName);
    else permSet.delete(perm.keyName);
  }

  return { roles: [...roleNames], perms: [...permSet] };
}

/**
 * Bumps perm_version on the user (caller updates the DB column) and mirrors it into Redis so
 * `authenticate.middleware.ts` can invalidate a live JWT's claims before its natural expiry.
 */
export async function invalidatePermissionCache(userId: number, newPermVersion: number): Promise<void> {
  await redis.set(`perm_version:${userId}`, newPermVersion);
}

/**
 * Call after ANY write to user_roles / user_permissions / role_permissions that could change
 * what a user is allowed to do. Increments users.perm_version and mirrors it to Redis so the
 * next request re-authenticates the user's claims instead of trusting a stale embedded JWT.
 */
export async function bumpPermVersion(userId: number): Promise<void> {
  const user = await User.findByPk(userId);
  if (!user) return;
  const newVersion = user.permVersion + 1;
  await user.update({ permVersion: newVersion });
  await invalidatePermissionCache(userId, newVersion);
}
