import { Router } from 'express';
import { z } from 'zod';
import { AuthSettings } from '@models/auth-settings.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { BadRequestError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { redis } from '@config/redis';

const updateSchema = z.object({
  allowSignup: z.boolean().optional(),
  allowSocialLogin: z.boolean().optional(),
  allowPasswordlessLogin: z.boolean().optional(),
  requireMfaForAdmins: z.boolean().optional(),
});

export const authSettingsRouter = Router();
authSettingsRouter.use(authenticate, scopeToOrganization, requirePermission('settings:manage'));

authSettingsRouter.get('/', async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  const [settings] = await AuthSettings.findOrCreate({ where: { organizationId: req.organizationId }, defaults: { organizationId: req.organizationId } });
  res.json(settings);
});

authSettingsRouter.patch('/', validate(updateSchema), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  const [settings] = await AuthSettings.findOrCreate({ where: { organizationId: req.organizationId }, defaults: { organizationId: req.organizationId } });
  await settings.update(req.body);
  // Drop the cached copy so the toggle applies to the very next login, matching the page's
  // "Changes apply immediately" promise rather than waiting out the 5-minute TTL.
  await redis.del(`auth-settings:${req.organizationId}`);
  await recordAudit({ req, action: 'admin.auth_settings.update', targetType: 'organization', targetId: req.organizationId, metadata: req.body });
  res.json(settings);
});
