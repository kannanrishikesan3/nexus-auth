import { Router } from 'express';
import { Op } from 'sequelize';
import { AuditLog } from '@models/audit-log.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { isSuperAdmin } from '@middleware/require-permission.middleware';

const SECURITY_ACTIONS = [
  'login.account_locked',
  'refresh.reuse_detected',
  'session.idle_timeout',
  'mfa.disabled',
  'mfa.recovery_codes_regenerated',
  'password.reset',
  'admin.user.suspend',
  'admin.user.lock',
  'admin.user.delete',
  'admin.user.mfa_reset',
  'admin.application.rotate_secret',
  'admin.application.delete',
];

function paginationOf(req: import('express').Request) {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export const auditLogsRouter = Router();
auditLogsRouter.use(authenticate, scopeToOrganization);

/** GET /admin/audit-logs — full compliance trail, filterable by actor/action/date. */
auditLogsRouter.get('/', requirePermission('audit_logs:read'), async (req, res) => {
  const { page, pageSize, offset } = paginationOf(req);
  const where: Record<string, unknown> = {};
  if (!isSuperAdmin(req.user!.perms)) where.organizationId = req.organizationId;
  if (req.query.actorId) where.actorId = Number(req.query.actorId);
  if (req.query.action) where.action = { [Op.like]: `%${req.query.action}%` };
  if (req.query.from || req.query.to) {
    where.createdAt = {
      ...(req.query.from ? { [Op.gte]: new Date(String(req.query.from)) } : {}),
      ...(req.query.to ? { [Op.lte]: new Date(String(req.query.to)) } : {}),
    };
  }

  const { rows, count } = await AuditLog.findAndCountAll({
    where,
    limit: pageSize,
    offset,
    order: [['createdAt', 'DESC']],
  });
  res.json({ data: rows, meta: { page, pageSize, total: count } });
});

/** GET /admin/security-logs — the security-relevant subset of the same audit trail. */
export const securityLogsRouter = Router();
securityLogsRouter.use(authenticate, scopeToOrganization);
securityLogsRouter.get('/', requirePermission('security_logs:read'), async (req, res) => {
  const { page, pageSize, offset } = paginationOf(req);
  const where: Record<string, unknown> = { action: { [Op.in]: SECURITY_ACTIONS } };
  if (!isSuperAdmin(req.user!.perms)) where.organizationId = req.organizationId;

  const { rows, count } = await AuditLog.findAndCountAll({
    where,
    limit: pageSize,
    offset,
    order: [['createdAt', 'DESC']],
  });
  res.json({ data: rows, meta: { page, pageSize, total: count } });
});
