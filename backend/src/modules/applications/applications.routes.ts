import { Router } from 'express';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { BadRequestError } from '@common/errors/AppError';
import { createApplicationSchema, updateApplicationSchema } from './dto/application.dto';
import { applicationsService } from './applications.service';

function requireOrg(req: import('express').Request): number {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  return req.organizationId;
}

export const applicationsRouter = Router();
// Reuses api_keys:manage — an application's credentials are the same class of secret, so anyone
// trusted to manage API keys is exactly who should manage applications.
applicationsRouter.use(authenticate, scopeToOrganization, requirePermission('api_keys:manage'));

applicationsRouter.get('/', async (req, res) => res.json({ data: await applicationsService.list(requireOrg(req)) }));
applicationsRouter.get('/:id', async (req, res) => res.json(await applicationsService.getOrThrow(Number(req.params.id), requireOrg(req))));
applicationsRouter.get('/:id/users', async (req, res) =>
  res.json({ data: await applicationsService.listEndUsers(Number(req.params.id), requireOrg(req)) }),
);
applicationsRouter.post('/', validate(createApplicationSchema), async (req, res) =>
  res.status(201).json(await applicationsService.create(requireOrg(req), req.body, req)),
);
applicationsRouter.patch('/:id', validate(updateApplicationSchema), async (req, res) =>
  res.json(await applicationsService.update(Number(req.params.id), requireOrg(req), req.body, req)),
);
// graceHours: how long the outgoing secret keeps working so the tenant can deploy the new one.
// Pass 0 for an immediate cutover, which is what you want if the old secret has leaked.
applicationsRouter.post('/:id/rotate-secret', async (req, res) => {
  const graceHours = req.body?.graceHours === undefined ? undefined : Number(req.body.graceHours);
  if (graceHours !== undefined && (!Number.isFinite(graceHours) || graceHours < 0 || graceHours > 168)) {
    throw new BadRequestError('graceHours must be between 0 and 168.');
  }
  res.json(await applicationsService.rotateSecret(Number(req.params.id), requireOrg(req), req, graceHours));
});

/** Ends a rotation grace window early. */
applicationsRouter.post('/:id/revoke-previous-secret', async (req, res) => {
  await applicationsService.revokePreviousSecret(Number(req.params.id), requireOrg(req), req);
  res.status(204).send();
});
applicationsRouter.delete('/:id', async (req, res) => {
  await applicationsService.remove(Number(req.params.id), requireOrg(req), req);
  res.status(204).send();
});
