import { Request } from 'express';
import { Op } from 'sequelize';
import { Organization } from '@models/organization.model';
import { OrganizationMember } from '@models/organization-member.model';
import { PasswordPolicy } from '@models/password-policy.model';
import { SessionPolicy } from '@models/session-policy.model';
import { NotFoundError, ConflictError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { isSuperAdmin } from '@middleware/require-permission.middleware';
import { CreateOrganizationDto, UpdateOrganizationDto } from './dto/organization.dto';

export class OrganizationsService {
  /**
   * Super Admin sees the whole platform; everyone else only ever sees organizations they are
   * a member of. Without this scoping, any org-level admin with `organizations:read` (a normal
   * grant — see the seeded 'admin' role) could enumerate every tenant on the platform.
   */
  async list(req: Request) {
    if (isSuperAdmin(req.user!.perms)) return Organization.findAll({ order: [['createdAt', 'DESC']] });

    const memberships = await OrganizationMember.findAll({ where: { userId: req.user!.id }, attributes: ['organizationId'] });
    const ids = memberships.map((m) => m.organizationId);
    if (!ids.length) return [];
    return Organization.findAll({ where: { id: { [Op.in]: ids } }, order: [['createdAt', 'DESC']] });
  }

  async getOrThrow(id: number, req: Request) {
    const org = await Organization.findByPk(id);
    if (!org) throw new NotFoundError('Organization not found.');

    if (!isSuperAdmin(req.user!.perms)) {
      const membership = await OrganizationMember.findOne({ where: { userId: req.user!.id, organizationId: id } });
      if (!membership) throw new NotFoundError('Organization not found.'); // 404, not 403 — don't confirm existence to non-members
    }
    return org;
  }

  async create(dto: CreateOrganizationDto, req: Request) {
    const existing = await Organization.findOne({ where: { slug: dto.slug } });
    if (existing) throw new ConflictError('An organization with this slug already exists.');

    const org = await Organization.create(dto);
    // Every organization gets policy rows immediately so policy reads never have to null-check.
    await PasswordPolicy.create({ organizationId: org.id });
    await SessionPolicy.create({ organizationId: org.id });

    await recordAudit({ req, action: 'admin.organization.create', targetType: 'organization', targetId: org.id });
    return org;
  }

  async update(id: number, dto: UpdateOrganizationDto, req: Request) {
    const org = await this.getOrThrow(id, req);
    await org.update(dto);
    await recordAudit({ req, action: 'admin.organization.update', targetType: 'organization', targetId: id, metadata: dto });
    return org;
  }

  async remove(id: number, req: Request) {
    const org = await this.getOrThrow(id, req);
    await org.destroy();
    await recordAudit({ req, action: 'admin.organization.delete', targetType: 'organization', targetId: id });
  }
}

export const organizationsService = new OrganizationsService();
