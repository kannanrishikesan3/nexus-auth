import { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '@common/errors/AppError';

const SUPER_ADMIN_WILDCARD = '*:*';

/** Super Admin holds the wildcard permission and bypasses per-permission and org-scope checks. */
export function isSuperAdmin(perms: string[]): boolean {
  return perms.includes(SUPER_ADMIN_WILDCARD);
}

export function requirePermission(permission: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw new UnauthorizedError();
    if (isSuperAdmin(req.user.perms) || req.user.perms.includes(permission)) {
      next();
      return;
    }
    throw new ForbiddenError(`Missing required permission: ${permission}`);
  };
}

/** Any-of variant for routes reachable by more than one role's permission set. */
export function requireAnyPermission(...permissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw new UnauthorizedError();
    if (isSuperAdmin(req.user.perms) || permissions.some((p) => req.user!.perms.includes(p))) {
      next();
      return;
    }
    throw new ForbiddenError(`Missing one of required permissions: ${permissions.join(', ')}`);
  };
}
