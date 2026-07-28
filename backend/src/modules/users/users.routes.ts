import { Router } from 'express';
import { usersController } from './users.controller';
import { authenticate } from '@middleware/authenticate.middleware';
import { requirePermission } from '@middleware/require-permission.middleware';
import { scopeToOrganization } from '@middleware/scope-to-organization.middleware';
import { validate } from '@middleware/validate.middleware';
import {
  listUsersQuerySchema,
  adminCreateUserSchema,
  adminUpdateUserSchema,
  requestEmailChangeSchema,
  assignRoleSchema,
  assignOrganizationSchema,
  assignPermissionSchema,
} from './dto/user.dto';

export const adminUsersRouter = Router();
adminUsersRouter.use(authenticate, scopeToOrganization);

adminUsersRouter.get('/', requirePermission('users:read'), validate(listUsersQuerySchema, 'query'), (req, res) => usersController.list(req, res));
adminUsersRouter.get('/:id', requirePermission('users:read'), (req, res) => usersController.get(req, res));
adminUsersRouter.get('/:id/roles', requirePermission('users:read'), (req, res) => usersController.listRoles(req, res));
adminUsersRouter.get('/:id/organizations', requirePermission('users:read'), (req, res) => usersController.listOrganizations(req, res));
adminUsersRouter.get('/:id/permissions', requirePermission('users:read'), (req, res) => usersController.listPermissionOverrides(req, res));
adminUsersRouter.post('/', requirePermission('users:create'), validate(adminCreateUserSchema), (req, res) => usersController.create(req, res));
adminUsersRouter.patch('/:id', requirePermission('users:update'), validate(adminUpdateUserSchema), (req, res) => usersController.update(req, res));
adminUsersRouter.delete('/:id', requirePermission('users:delete'), (req, res) => usersController.remove(req, res));

adminUsersRouter.post('/:id/suspend', requirePermission('users:suspend'), (req, res) => usersController.suspend(req, res));
adminUsersRouter.post('/:id/unsuspend', requirePermission('users:suspend'), (req, res) => usersController.unsuspend(req, res));
adminUsersRouter.post('/:id/lock', requirePermission('users:lock'), (req, res) => usersController.lock(req, res));
adminUsersRouter.post('/:id/unlock', requirePermission('users:lock'), (req, res) => usersController.unlock(req, res));
adminUsersRouter.post('/:id/reset-password', requirePermission('users:password:reset'), (req, res) => usersController.adminResetPassword(req, res));
adminUsersRouter.post('/:id/verify-email', requirePermission('users:verify'), (req, res) => usersController.verifyEmail(req, res));
adminUsersRouter.post('/:id/mfa/reset', requirePermission('users:mfa:reset'), (req, res) => usersController.resetMfa(req, res));

adminUsersRouter.post('/:id/roles', requirePermission('roles:assign'), validate(assignRoleSchema), (req, res) => usersController.assignRole(req, res));
adminUsersRouter.delete('/:id/roles/:roleId', requirePermission('roles:assign'), (req, res) => usersController.removeRole(req, res));
adminUsersRouter.post('/:id/organizations', requirePermission('organizations:manage'), validate(assignOrganizationSchema), (req, res) => usersController.assignOrganization(req, res));
adminUsersRouter.post('/:id/permissions', requirePermission('permissions:assign'), validate(assignPermissionSchema), (req, res) => usersController.assignPermission(req, res));

export const meRouter = Router();
meRouter.use(authenticate);
meRouter.get('/', (req, res) => usersController.me(req, res));
meRouter.patch('/profile', (req, res) => usersController.updateMyProfile(req, res));
meRouter.post('/email/change-request', validate(requestEmailChangeSchema), (req, res) => usersController.requestEmailChange(req, res));

/** Public — the confirmation token itself is the proof, the confirming browser may not be logged in. */
export const emailChangeRouter = Router();
emailChangeRouter.get('/:token', (req, res) => usersController.confirmEmailChange(req, res));
