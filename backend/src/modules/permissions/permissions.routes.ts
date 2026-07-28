import { Router } from 'express';
import { Permission } from '@models/permission.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';

export const permissionsRouter = Router();
permissionsRouter.use(authenticate);

permissionsRouter.get('/', requirePermission('permissions:read'), async (_req, res) => {
  const permissions = await Permission.findAll({ order: [['resource', 'ASC'], ['action', 'ASC']] });
  res.json({ data: permissions });
});
