import { Router } from 'express';
import { z } from 'zod';
import { Organization } from '@models/organization.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { BadRequestError, NotFoundError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';

/**
 * Billing is intentionally a thin shell over Organization.plan/status rather than a full
 * metering engine (see docs/01-PRD.md §4.2) — this is where a real Stripe (or similar)
 * integration plugs in: swap the body of `update` for a subscription-update API call and
 * treat this org row as the local mirror of the provider's webhook-driven state.
 */
export const billingRouter = Router();
billingRouter.use(authenticate, scopeToOrganization);

billingRouter.get('/', requirePermission('billing:read'), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  const org = await Organization.findByPk(req.organizationId);
  if (!org) throw new NotFoundError('Organization not found.');
  res.json({ plan: org.plan, status: org.status });
});

const updateSubscriptionSchema = z.object({ plan: z.enum(['free', 'pro', 'enterprise']) });

billingRouter.patch('/subscription', requirePermission('billing:manage'), validate(updateSubscriptionSchema), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  const org = await Organization.findByPk(req.organizationId);
  if (!org) throw new NotFoundError('Organization not found.');
  await org.update({ plan: req.body.plan });
  await recordAudit({ req, action: 'admin.billing.plan_change', targetType: 'organization', targetId: org.id, metadata: { plan: req.body.plan } });
  res.json({ plan: org.plan, status: org.status });
});

billingRouter.get('/invoices', requirePermission('billing:read'), async (_req, res) => {
  // No payment provider wired up yet — see module comment above.
  res.json({ data: [] });
});
