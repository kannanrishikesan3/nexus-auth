import { Router } from 'express';
import { rolesController } from './roles.controller';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import { createRoleSchema, updateRoleSchema, addPermissionToRoleSchema } from './dto/role.dto';

export const rolesRouter = Router();
rolesRouter.use(authenticate, scopeToOrganization);

rolesRouter.get('/', requirePermission('roles:read'), (req, res) => rolesController.list(req, res));
rolesRouter.get('/:id', requirePermission('roles:read'), (req, res) => rolesController.get(req, res));
rolesRouter.post('/', requirePermission('roles:manage'), validate(createRoleSchema), (req, res) => rolesController.create(req, res));
rolesRouter.patch('/:id', requirePermission('roles:manage'), validate(updateRoleSchema), (req, res) => rolesController.update(req, res));
rolesRouter.delete('/:id', requirePermission('roles:manage'), (req, res) => rolesController.remove(req, res));
rolesRouter.post('/:id/permissions', requirePermission('roles:manage'), validate(addPermissionToRoleSchema), (req, res) => rolesController.addPermission(req, res));
rolesRouter.delete('/:id/permissions/:permId', requirePermission('roles:manage'), (req, res) => rolesController.removePermission(req, res));
