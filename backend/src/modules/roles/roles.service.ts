import { Request } from 'express';
import { Op } from 'sequelize';
import { Role } from '@models/role.model';
import { Permission } from '@models/permission.model';
import { RolePermission } from '@models/role-permission.model';
import { UserRole } from '@models/user-role.model';
import { NotFoundError, BadRequestError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { bumpPermVersion } from '@common/utils/permissions';
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';

async function bumpPermVersionForEveryHolderOf(roleId: number): Promise<void> {
  const holders = await UserRole.findAll({ where: { roleId }, attributes: ['userId'] });
  await Promise.all(holders.map((h) => bumpPermVersion(h.userId)));
}

export class RolesService {
  list(organizationId: number | null) {
    return Role.findAll({
      where: { organizationId: { [Op.or]: [null, organizationId] } },
      include: [Permission],
      order: [['name', 'ASC']],
    });
  }

  async getOrThrow(id: number) {
    const role = await Role.findByPk(id, { include: [Permission] });
    if (!role) throw new NotFoundError('Role not found.');
    return role;
  }

  async create(dto: CreateRoleDto, req: Request) {
    const role = await Role.create({ name: dto.name, description: dto.description ?? null, organizationId: dto.organizationId ?? req.user!.orgId });
    await recordAudit({ req, action: 'admin.role.create', targetType: 'role', targetId: role.id });
    return role;
  }

  async update(id: number, dto: UpdateRoleDto, req: Request) {
    const role = await this.getOrThrow(id);
    if (role.isSystem) throw new BadRequestError('System roles cannot be renamed or edited.');
    await role.update(dto);
    await recordAudit({ req, action: 'admin.role.update', targetType: 'role', targetId: id, metadata: dto });
    return role;
  }

  async remove(id: number, req: Request) {
    const role = await this.getOrThrow(id);
    if (role.isSystem) throw new BadRequestError('System roles cannot be deleted.');
    await role.destroy();
    await recordAudit({ req, action: 'admin.role.delete', targetType: 'role', targetId: id });
  }

  async addPermission(roleId: number, permissionId: number, req: Request) {
    const role = await this.getOrThrow(roleId);
    if (role.isSystem) throw new BadRequestError('System role permission bundles are fixed.');
    await RolePermission.findOrCreate({ where: { roleId, permissionId } });
    await bumpPermVersionForEveryHolderOf(roleId);
    await recordAudit({ req, action: 'admin.role.permission_add', targetType: 'role', targetId: roleId, metadata: { permissionId } });
  }

  async removePermission(roleId: number, permissionId: number, req: Request) {
    const role = await this.getOrThrow(roleId);
    if (role.isSystem) throw new BadRequestError('System role permission bundles are fixed.');
    await RolePermission.destroy({ where: { roleId, permissionId } });
    await bumpPermVersionForEveryHolderOf(roleId);
    await recordAudit({ req, action: 'admin.role.permission_remove', targetType: 'role', targetId: roleId, metadata: { permissionId } });
  }
}

export const rolesService = new RolesService();
