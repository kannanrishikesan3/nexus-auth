import { Router } from 'express';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { upsertTemplateSchema } from './dto/template.dto';
import { templatesService } from './templates.service';

export const templatesRouter = Router();
templatesRouter.use(authenticate, scopeToOrganization, requirePermission('templates:manage'));

templatesRouter.get('/', async (req, res) => res.json({ data: await templatesService.list(req.organizationId ?? null) }));
templatesRouter.get('/:id', async (req, res) => res.json(await templatesService.getOrThrow(Number(req.params.id))));
templatesRouter.post('/', validate(upsertTemplateSchema), async (req, res) =>
  res.status(201).json(await templatesService.upsert(req.organizationId ?? null, req.body, req)),
);
templatesRouter.patch('/:id', validate(upsertTemplateSchema), async (req, res) =>
  res.json(await templatesService.upsert(req.organizationId ?? null, req.body, req)),
);
templatesRouter.delete('/:id', async (req, res) => {
  await templatesService.remove(Number(req.params.id), req);
  res.status(204).send();
});

/** GET /admin/emails and /admin/sms — read-only filtered views over the same template store. */
export const emailsRouter = Router();
emailsRouter.use(authenticate, scopeToOrganization, requirePermission('templates:manage'));
emailsRouter.get('/', async (req, res) => {
  const templates = await templatesService.list(req.organizationId ?? null);
  res.json({ data: templates.filter((t) => !t.type.startsWith('sms_')) });
});

export const smsRouter = Router();
smsRouter.use(authenticate, scopeToOrganization, requirePermission('templates:manage'));
smsRouter.get('/', async (req, res) => {
  const templates = await templatesService.list(req.organizationId ?? null);
  res.json({ data: templates.filter((t) => t.type.startsWith('sms_')) });
});
