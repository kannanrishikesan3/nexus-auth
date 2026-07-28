import { Request, Response } from 'express';
import { usersService } from './users.service';
import { toPublicUser } from './user.presenter';

export class UsersController {
  async list(req: Request, res: Response) {
    const result = await usersService.list(req.organizationId ?? null, req.query as any);
    res.json({ data: result.data.map(toPublicUser), meta: result.meta });
  }

  async get(req: Request, res: Response) {
    const user = await usersService.getOrThrow(Number(req.params.id));
    res.json(toPublicUser(user));
  }

  async listRoles(req: Request, res: Response) {
    res.json({ data: await usersService.listRoles(Number(req.params.id)) });
  }

  async listOrganizations(req: Request, res: Response) {
    res.json({ data: await usersService.listOrganizations(Number(req.params.id)) });
  }

  async listPermissionOverrides(req: Request, res: Response) {
    res.json({ data: await usersService.listPermissionOverrides(Number(req.params.id)) });
  }

  async create(req: Request, res: Response) {
    const user = await usersService.adminCreate(req.body, req);
    res.status(201).json(toPublicUser(user));
  }

  async update(req: Request, res: Response) {
    const user = await usersService.adminUpdate(Number(req.params.id), req.body, req);
    res.json(toPublicUser(user));
  }

  async remove(req: Request, res: Response) {
    await usersService.delete(Number(req.params.id), req);
    res.status(204).send();
  }

  async suspend(req: Request, res: Response) {
    await usersService.suspend(Number(req.params.id), true, req);
    res.status(200).json({ message: 'User suspended.' });
  }

  async unsuspend(req: Request, res: Response) {
    await usersService.suspend(Number(req.params.id), false, req);
    res.status(200).json({ message: 'User unsuspended.' });
  }

  async lock(req: Request, res: Response) {
    await usersService.lock(Number(req.params.id), true, req);
    res.status(200).json({ message: 'User locked.' });
  }

  async unlock(req: Request, res: Response) {
    await usersService.lock(Number(req.params.id), false, req);
    res.status(200).json({ message: 'User unlocked.' });
  }

  async adminResetPassword(req: Request, res: Response) {
    await usersService.adminResetPassword(Number(req.params.id), req);
    res.status(200).json({ message: 'Password reset email sent.' });
  }

  async verifyEmail(req: Request, res: Response) {
    await usersService.verifyEmail(Number(req.params.id), req);
    res.status(200).json({ message: 'Email marked as verified.' });
  }

  async resetMfa(req: Request, res: Response) {
    await usersService.resetMfa(Number(req.params.id), req);
    res.status(200).json({ message: 'MFA has been reset for this user.' });
  }

  async assignRole(req: Request, res: Response) {
    await usersService.assignRole(Number(req.params.id), req.body, req);
    res.status(201).json({ message: 'Role assigned.' });
  }

  async removeRole(req: Request, res: Response) {
    const organizationId = req.query.organizationId ? Number(req.query.organizationId) : null;
    await usersService.removeRole(Number(req.params.id), Number(req.params.roleId), organizationId, req);
    res.status(204).send();
  }

  async assignOrganization(req: Request, res: Response) {
    await usersService.assignOrganization(Number(req.params.id), req.body, req);
    res.status(201).json({ message: 'Organization assigned.' });
  }

  async assignPermission(req: Request, res: Response) {
    await usersService.assignPermission(Number(req.params.id), req.body, req);
    res.status(201).json({ message: 'Permission assigned.' });
  }

  // ---- Self-service ----
  async me(req: Request, res: Response) {
    const user = await usersService.getOrThrow(req.user!.id);
    res.json({
      ...toPublicUser(user),
      roles: req.user!.roles,
      permissions: req.user!.perms,
      // 'end_user' = someone who belongs to a customer's application, not to Nexus itself. The
      // Nexus frontend uses this to keep them out of its own dashboard entirely; they should only
      // ever be logging in through the product that provisioned them.
      accountType: await usersService.resolveAccountType(req.user!.id),
      // Re-derived per request rather than trusted from the login response, so refreshing the page
      // or opening a new tab can't sidestep a required enrollment.
      mfaEnrollmentRequired: await usersService.isMfaEnrollmentRequired(user, req.user!.roles, req.user!.orgId),
    });
  }

  async updateMyProfile(req: Request, res: Response) {
    const user = await usersService.updateOwnProfile(req.user!.id, req.body);
    res.json(toPublicUser(user));
  }

  async requestEmailChange(req: Request, res: Response) {
    await usersService.requestEmailChange(req.user!.id, req.body, req);
    res.status(200).json({ message: 'If that email is available, a confirmation link has been sent to it.' });
  }

  async confirmEmailChange(req: Request, res: Response) {
    const user = await usersService.confirmEmailChange(req.params.token, req);
    res.status(200).json(user);
  }
}

export const usersController = new UsersController();
