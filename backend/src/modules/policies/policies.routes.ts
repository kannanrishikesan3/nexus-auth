import { Router } from 'express';
import { policiesService } from './policies.service';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { passwordPolicySchema, sessionPolicySchema } from './dto/policy.dto';
import { BadRequestError } from '@common/errors/AppError';

export const passwordPoliciesRouter = Router();
passwordPoliciesRouter.use(authenticate, scopeToOrganization);
passwordPoliciesRouter.get('/', requirePermission('settings:manage'), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.json(await policiesService.getPasswordPolicy(req.organizationId));
});
passwordPoliciesRouter.patch('/', requirePermission('settings:manage'), validate(passwordPolicySchema), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.json(await policiesService.updatePasswordPolicy(req.organizationId, req.body, req));
});

export const sessionPoliciesRouter = Router();
sessionPoliciesRouter.use(authenticate, scopeToOrganization);
sessionPoliciesRouter.get('/', requirePermission('settings:manage'), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.json(await policiesService.getSessionPolicy(req.organizationId));
});
sessionPoliciesRouter.patch('/', requirePermission('settings:manage'), validate(sessionPolicySchema), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.json(await policiesService.updateSessionPolicy(req.organizationId, req.body, req));
});
