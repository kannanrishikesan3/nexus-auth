import { Router } from 'express';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { BadRequestError } from '@common/errors/AppError';
import { createApiKeySchema } from './dto/api-key.dto';
import { apiKeysService } from './api-keys.service';

export const apiKeysRouter = Router();
apiKeysRouter.use(authenticate, scopeToOrganization);

apiKeysRouter.get('/', requirePermission('api_keys:manage'), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.json({ data: await apiKeysService.list(req.organizationId) });
});

apiKeysRouter.post('/', requirePermission('api_keys:manage'), validate(createApiKeySchema), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.status(201).json(await apiKeysService.create(req.organizationId, req.user!.id, req.body, req));
});

apiKeysRouter.delete('/:id', requirePermission('api_keys:manage'), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  await apiKeysService.revoke(Number(req.params.id), req.organizationId, req);
  res.status(204).send();
});

/** /me/api-keys — same service, scoped to keys the caller personally created (Developer role self-service). */
export const myApiKeysRouter = Router();
myApiKeysRouter.use(authenticate, scopeToOrganization);

myApiKeysRouter.get('/', async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.json({ data: await apiKeysService.list(req.organizationId, req.user!.id) });
});

myApiKeysRouter.post('/', validate(createApiKeySchema), async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  res.status(201).json(await apiKeysService.create(req.organizationId, req.user!.id, req.body, req));
});

myApiKeysRouter.delete('/:id', async (req, res) => {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  await apiKeysService.revoke(Number(req.params.id), req.organizationId, req);
  res.status(204).send();
});
