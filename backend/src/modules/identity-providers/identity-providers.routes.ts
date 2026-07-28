import { Router } from 'express';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { BadRequestError } from '@common/errors/AppError';
import { upsertIdentityProviderSchema, toggleIdentityProviderSchema } from './dto/identity-provider.dto';
import { identityProvidersService } from './identity-providers.service';

function requireOrg(req: import('express').Request): number {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  return req.organizationId;
}

export const identityProvidersRouter = Router();
identityProvidersRouter.use(authenticate, scopeToOrganization, requirePermission('identity_providers:manage'));

identityProvidersRouter.get('/', async (req, res) => res.json({ data: await identityProvidersService.list(requireOrg(req)) }));
identityProvidersRouter.get('/:id', async (req, res) => res.json(await identityProvidersService.getOrThrow(Number(req.params.id), requireOrg(req))));
identityProvidersRouter.post('/', validate(upsertIdentityProviderSchema), async (req, res) =>
  res.status(201).json(await identityProvidersService.upsert(requireOrg(req), req.body, req)),
);
identityProvidersRouter.patch('/:id', validate(toggleIdentityProviderSchema), async (req, res) =>
  res.json(await identityProvidersService.setEnabled(Number(req.params.id), requireOrg(req), req.body.enabled, req)),
);
identityProvidersRouter.delete('/:id', async (req, res) => {
  await identityProvidersService.remove(Number(req.params.id), requireOrg(req), req);
  res.status(204).send();
});

/** GET /admin/oauth-providers — read-only convenience alias (toggle social providers on/off). */
export const oauthProvidersRouter = Router();
oauthProvidersRouter.use(authenticate, scopeToOrganization, requirePermission('identity_providers:manage'));
oauthProvidersRouter.get('/', async (req, res) => res.json({ data: await identityProvidersService.list(requireOrg(req)) }));
oauthProvidersRouter.patch('/:id', validate(toggleIdentityProviderSchema), async (req, res) =>
  res.json(await identityProvidersService.setEnabled(Number(req.params.id), requireOrg(req), req.body.enabled, req)),
);
