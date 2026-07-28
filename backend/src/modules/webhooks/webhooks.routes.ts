import { Router } from 'express';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { BadRequestError } from '@common/errors/AppError';
import { createWebhookSchema, updateWebhookSchema } from './dto/webhook.dto';
import { webhooksService } from './webhooks.service';

export const webhooksRouter = Router();
webhooksRouter.use(authenticate, scopeToOrganization, requirePermission('webhooks:manage'));

function requireOrg(req: import('express').Request): number {
  if (!req.organizationId) throw new BadRequestError('An organization context is required.');
  return req.organizationId;
}

webhooksRouter.get('/', async (req, res) => res.json({ data: await webhooksService.list(requireOrg(req)) }));
webhooksRouter.get('/:id', async (req, res) => res.json(await webhooksService.getOrThrow(Number(req.params.id), requireOrg(req))));
webhooksRouter.post('/', validate(createWebhookSchema), async (req, res) =>
  res.status(201).json(await webhooksService.create(requireOrg(req), req.body, req)),
);
webhooksRouter.patch('/:id', validate(updateWebhookSchema), async (req, res) =>
  res.json(await webhooksService.update(Number(req.params.id), requireOrg(req), req.body, req)),
);
webhooksRouter.delete('/:id', async (req, res) => {
  await webhooksService.remove(Number(req.params.id), requireOrg(req), req);
  res.status(204).send();
});
webhooksRouter.get('/:id/deliveries', async (req, res) =>
  res.json({ data: await webhooksService.listDeliveries(Number(req.params.id), requireOrg(req)) }),
);
webhooksRouter.post('/:id/test', async (req, res) => {
  await webhooksService.sendTestEvent(Number(req.params.id), requireOrg(req), req);
  res.status(200).json({ message: 'Test event queued.' });
});
