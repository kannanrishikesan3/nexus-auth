import { Request, Response } from 'express';
import { organizationsService } from './organizations.service';

export class OrganizationsController {
  async list(req: Request, res: Response) {
    res.json({ data: await organizationsService.list(req) });
  }

  async get(req: Request, res: Response) {
    res.json(await organizationsService.getOrThrow(Number(req.params.id), req));
  }

  async create(req: Request, res: Response) {
    res.status(201).json(await organizationsService.create(req.body, req));
  }

  async update(req: Request, res: Response) {
    res.json(await organizationsService.update(Number(req.params.id), req.body, req));
  }

  async remove(req: Request, res: Response) {
    await organizationsService.remove(Number(req.params.id), req);
    res.status(204).send();
  }
}

export const organizationsController = new OrganizationsController();
