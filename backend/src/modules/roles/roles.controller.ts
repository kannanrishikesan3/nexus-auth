import { Request, Response } from 'express';
import { rolesService } from './roles.service';

export class RolesController {
  async list(req: Request, res: Response) {
    res.json({ data: await rolesService.list(req.organizationId ?? null) });
  }

  async get(req: Request, res: Response) {
    res.json(await rolesService.getOrThrow(Number(req.params.id)));
  }

  async create(req: Request, res: Response) {
    res.status(201).json(await rolesService.create(req.body, req));
  }

  async update(req: Request, res: Response) {
    res.json(await rolesService.update(Number(req.params.id), req.body, req));
  }

  async remove(req: Request, res: Response) {
    await rolesService.remove(Number(req.params.id), req);
    res.status(204).send();
  }

  async addPermission(req: Request, res: Response) {
    await rolesService.addPermission(Number(req.params.id), req.body.permissionId, req);
    res.status(201).json({ message: 'Permission added to role.' });
  }

  async removePermission(req: Request, res: Response) {
    await rolesService.removePermission(Number(req.params.id), Number(req.params.permId), req);
    res.status(204).send();
  }
}

export const rolesController = new RolesController();
