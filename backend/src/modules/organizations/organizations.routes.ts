import { Router } from 'express';
import { organizationsController } from './organizations.controller';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { validate } from '@middleware/validate.middleware';
import { createOrganizationSchema, updateOrganizationSchema } from './dto/organization.dto';

export const organizationsRouter = Router();
organizationsRouter.use(authenticate);

organizationsRouter.get('/', requirePermission('organizations:read'), (req, res) => organizationsController.list(req, res));
organizationsRouter.get('/:id', requirePermission('organizations:read'), (req, res) => organizationsController.get(req, res));
organizationsRouter.post('/', requirePermission('organizations:manage'), validate(createOrganizationSchema), (req, res) => organizationsController.create(req, res));
organizationsRouter.patch('/:id', requirePermission('organizations:manage'), validate(updateOrganizationSchema), (req, res) => organizationsController.update(req, res));
organizationsRouter.delete('/:id', requirePermission('organizations:manage'), (req, res) => organizationsController.remove(req, res));
