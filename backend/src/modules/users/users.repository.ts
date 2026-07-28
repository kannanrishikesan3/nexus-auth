import { Op, WhereOptions } from 'sequelize';
import { User } from '@models/user.model';
import { OrganizationMember } from '@models/organization-member.model';
import { Organization } from '@models/organization.model';
import { UserRole } from '@models/user-role.model';
import { Role } from '@models/role.model';
import { UserPermission } from '@models/user-permission.model';
import { Permission } from '@models/permission.model';
import { MfaSecret } from '@models/mfa-secret.model';
import { MfaRecoveryCode } from '@models/mfa-recovery-code.model';
import { ListUsersQueryDto } from './dto/user.dto';

export class UsersRepository {
  async list(organizationId: number | null, query: ListUsersQueryDto) {
    const where: WhereOptions = {};
    if (query.status) where.status = query.status;
    if (query.search) {
      where[Op.or as any] = [
        { name: { [Op.like]: `%${query.search}%` } },
        { email: { [Op.like]: `%${query.search}%` } },
      ];
    }

    const include = organizationId
      ? [{ model: OrganizationMember, where: { organizationId }, attributes: [] as string[], required: true }]
      : [];

    const { rows, count } = await User.findAndCountAll({
      where,
      include,
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
      order: [['createdAt', 'DESC']],
      distinct: true,
    });

    return { rows, total: count };
  }

  findById(id: number) {
    return User.findByPk(id);
  }

  create(attrs: { name: string; email: string }) {
    return User.create({ name: attrs.name, email: attrs.email, passwordHash: null, status: 'pending_verification' });
  }

  update(user: User, attrs: Partial<User>) {
    return user.update(attrs);
  }

  softDelete(user: User) {
    return user.update({ deletedAt: new Date() });
  }

  setStatus(user: User, status: User['status']) {
    return user.update({ status });
  }

  setLock(user: User, lockedUntil: Date | null) {
    return user.update({ status: lockedUntil ? 'locked' : 'active', lockedUntil });
  }

  verifyEmail(user: User) {
    return user.update({ emailVerifiedAt: new Date(), status: user.status === 'pending_verification' ? 'active' : user.status });
  }

  async resetMfa(userId: number) {
    await MfaSecret.destroy({ where: { userId } });
    await MfaRecoveryCode.destroy({ where: { userId } });
    await User.update({ mfaEnabled: false }, { where: { id: userId } });
  }

  listRoles(userId: number) {
    return UserRole.findAll({ where: { userId }, include: [Role, Organization] });
  }

  listOrganizations(userId: number) {
    return OrganizationMember.findAll({ where: { userId }, include: [Organization] });
  }

  listPermissionOverrides(userId: number) {
    return UserPermission.findAll({ where: { userId }, include: [Permission, Organization] });
  }

  assignRole(userId: number, roleId: number, organizationId: number | null, grantedBy: number) {
    return UserRole.findOrCreate({
      where: { userId, roleId, organizationId },
      defaults: { userId, roleId, organizationId, grantedBy },
    });
  }

  removeRole(userId: number, roleId: number, organizationId: number | null) {
    return UserRole.destroy({ where: { userId, roleId, organizationId } });
  }

  assignOrganization(userId: number, organizationId: number, isPrimary: boolean) {
    return OrganizationMember.findOrCreate({
      where: { userId, organizationId },
      defaults: { userId, organizationId, isPrimary },
    });
  }

  assignPermission(userId: number, permissionId: number, organizationId: number | null, effect: 'grant' | 'deny') {
    return UserPermission.upsert({ userId, permissionId, organizationId, effect });
  }
}

export const usersRepository = new UsersRepository();
