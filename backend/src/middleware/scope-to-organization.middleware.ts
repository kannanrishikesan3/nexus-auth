import { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '@common/errors/AppError';
import { isSuperAdmin } from './require-permission.middleware';

/**
 * Resolves the organization a request is scoped to and stores it on req.organizationId.
 * Repositories must filter every multi-tenant query by this value. Super Admins may pass
 * ?organizationId= to cross into a specific tenant; everyone else is pinned to their own org.
 */
export function scopeToOrganization(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw new UnauthorizedError();

  if (isSuperAdmin(req.user.perms)) {
    const override = req.query.organizationId;
    req.organizationId = override ? Number(override) : req.user.orgId;
    next();
    return;
  }

  if (req.user.orgId === null) throw new ForbiddenError('This account is not attached to an organization.');
  req.organizationId = req.user.orgId;
  next();
}

declare global {
  namespace Express {
    interface Request {
      organizationId?: number | null;
    }
  }
}
