import { Router } from 'express';
import { Op, fn, col, literal } from 'sequelize';
import { User } from '@models/user.model';
import { AuditLog } from '@models/audit-log.model';
import { OrganizationMember } from '@models/organization-member.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { isSuperAdmin } from '@middleware/require-permission.middleware';

export const analyticsRouter = Router();
analyticsRouter.use(authenticate, scopeToOrganization, requirePermission('reports:read'));

async function orgUserIds(organizationId: number | null): Promise<number[] | null> {
  if (organizationId === null) return null;
  const members = await OrganizationMember.findAll({ where: { organizationId }, attributes: ['userId'] });
  return members.map((m) => m.userId);
}

analyticsRouter.get('/', async (req, res) => {
  const scopedToOrg = !isSuperAdmin(req.user!.perms);
  const userIds = scopedToOrg ? await orgUserIds(req.organizationId ?? null) : null;
  const userWhere = userIds ? { id: { [Op.in]: userIds } } : {};

  const [totalUsers, activeUsers, mfaAdopters, signupsLast30Days, loginsLast30Days] = await Promise.all([
    User.count({ where: userWhere }),
    User.count({ where: { ...userWhere, status: 'active' } }),
    User.count({ where: { ...userWhere, mfaEnabled: true } }),
    User.count({ where: { ...userWhere, createdAt: { [Op.gte]: literal('DATE_SUB(NOW(), INTERVAL 30 DAY)') } } }),
    AuditLog.count({
      where: {
        action: { [Op.like]: 'login.%' }, // covers login.success, login.mfa_success, login.magic_link, login.otp, login.oauth.*
        createdAt: { [Op.gte]: literal('DATE_SUB(NOW(), INTERVAL 30 DAY)') },
        ...(scopedToOrg && req.organizationId ? { organizationId: req.organizationId } : {}),
      },
    }),
  ]);

  res.json({
    totalUsers,
    activeUsers,
    mfaAdoptionRate: totalUsers > 0 ? Number((mfaAdopters / totalUsers).toFixed(3)) : 0,
    signupsLast30Days,
    loginsLast30Days,
  });
});

/**
 * GET /admin/analytics/integrations — logins broken out by which caller identified itself via
 * X-Client-Key (see identifyClientApiKey). "Direct" is Nexus's own frontend / any caller that
 * didn't send a client key at all. Aggregated in JS rather than JSON_EXTRACT SQL — audit_logs at
 * this scale (30-day window, admin-only, low request rate) doesn't need DB-side aggregation.
 */
analyticsRouter.get('/integrations', async (req, res) => {
  const scopedToOrg = !isSuperAdmin(req.user!.perms);
  const rows = await AuditLog.findAll({
    attributes: ['metadata'],
    where: {
      action: { [Op.like]: 'login.%' },
      createdAt: { [Op.gte]: literal('DATE_SUB(NOW(), INTERVAL 30 DAY)') },
      ...(scopedToOrg && req.organizationId ? { organizationId: req.organizationId } : {}),
    },
    raw: true,
  });

  const counts = new Map<string, { label: string; count: number }>();
  for (const row of rows) {
    const metadata = row.metadata as { viaApiKeyId?: number; viaApiKeyName?: string } | null;
    const key = metadata?.viaApiKeyId ? String(metadata.viaApiKeyId) : 'direct';
    const label = metadata?.viaApiKeyName ?? 'Direct (Nexus frontend)';
    const existing = counts.get(key);
    if (existing) existing.count += 1;
    else counts.set(key, { label, count: 1 });
  }

  res.json({ data: [...counts.values()].sort((a, b) => b.count - a.count) });
});

/** GET /admin/reports — same underlying data, shaped as an exportable daily series. */
export const reportsRouter = Router();
reportsRouter.use(authenticate, scopeToOrganization, requirePermission('reports:read'));

reportsRouter.get('/', async (req, res) => {
  const scopedToOrg = !isSuperAdmin(req.user!.perms);
  const rows = await AuditLog.findAll({
    attributes: [[fn('DATE', col('created_at')), 'day'], [fn('COUNT', col('id')), 'count']],
    where: {
      action: 'login.success',
      createdAt: { [Op.gte]: literal('DATE_SUB(NOW(), INTERVAL 30 DAY)') },
      ...(scopedToOrg && req.organizationId ? { organizationId: req.organizationId } : {}),
    },
    group: [fn('DATE', col('created_at'))],
    order: [[fn('DATE', col('created_at')), 'ASC']],
    raw: true,
  });
  res.json({ data: rows });
});
