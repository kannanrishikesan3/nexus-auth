import { Request } from 'express';
import { Application } from '@models/application.model';
import { ApplicationUser } from '@models/application-user.model';
import { User } from '@models/user.model';
import { generateOpaqueToken, sha256Hex } from '@common/utils/tokens';
import { NotFoundError, ConflictError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { toPublicUser } from '@modules/users/user.presenter';
import { CreateApplicationDto, UpdateApplicationDto } from './dto/application.dto';

const CLIENT_SECRET_PREFIX = 'nxa_';
/** Long enough for a customer to notice and deploy, short enough to bound the exposure. */
const DEFAULT_ROTATION_GRACE_HOURS = 24;

export class ApplicationsService {
  async list(organizationId: number) {
    const applications = await Application.findAll({
      where: { organizationId },
      attributes: ['id', 'organizationId', 'name', 'clientId', 'allowedOrigins', 'enabled', 'createdAt'], // never return clientSecretHash
      order: [['createdAt', 'DESC']],
    });

    // End-user counts make the Applications page immediately useful — it's the tenant's answer to
    // "how many people actually use each of my products".
    return Promise.all(
      applications.map(async (application) => ({
        ...application.toJSON(),
        endUserCount: await ApplicationUser.count({ where: { applicationId: application.id } }),
      })),
    );
  }

  async getOrThrow(id: number, organizationId: number) {
    const application = await Application.findOne({
      where: { id, organizationId },
      attributes: ['id', 'organizationId', 'name', 'clientId', 'allowedOrigins', 'enabled', 'createdAt'],
    });
    if (!application) throw new NotFoundError('Application not found.');
    return application;
  }

  async create(organizationId: number, dto: CreateApplicationDto, req: Request) {
    const duplicate = await Application.findOne({ where: { organizationId, name: dto.name } });
    if (duplicate) throw new ConflictError('An application with this name already exists.');

    const clientId = `app_${generateOpaqueToken(12)}`;
    const clientSecret = `${CLIENT_SECRET_PREFIX}${generateOpaqueToken(24)}`;

    const application = await Application.create({
      organizationId,
      name: dto.name,
      clientId,
      clientSecretHash: sha256Hex(clientSecret),
      allowedOrigins: dto.allowedOrigins ?? null,
    });

    await recordAudit({ req, action: 'admin.application.create', targetType: 'application', targetId: application.id });

    // clientSecret is returned exactly once, at creation — only its hash is persisted.
    return { id: application.id, name: application.name, clientId, clientSecret, enabled: application.enabled };
  }

  async update(id: number, organizationId: number, dto: UpdateApplicationDto, req: Request) {
    const application = await Application.findOne({ where: { id, organizationId } });
    if (!application) throw new NotFoundError('Application not found.');
    await application.update(dto);
    await recordAudit({ req, action: 'admin.application.update', targetType: 'application', targetId: id, metadata: dto });
    return this.getOrThrow(id, organizationId);
  }

  /**
   * Rotates the client secret, keeping the outgoing one alive for a grace window so the tenant can
   * deploy the new value without an outage. Pass graceHours: 0 for an immediate cutover — which is
   * what you want when the old secret is believed compromised.
   */
  async rotateSecret(id: number, organizationId: number, req: Request, graceHours = DEFAULT_ROTATION_GRACE_HOURS) {
    const application = await Application.findOne({ where: { id, organizationId } });
    if (!application) throw new NotFoundError('Application not found.');

    const clientSecret = `${CLIENT_SECRET_PREFIX}${generateOpaqueToken(24)}`;
    const keepOldUntil = graceHours > 0 ? new Date(Date.now() + graceHours * 3600_000) : null;

    await application.update({
      clientSecretHash: sha256Hex(clientSecret),
      // Deliberately the secret being replaced, not whatever was previously in the grace slot:
      // chaining rotations must never resurrect a secret two generations old.
      previousClientSecretHash: keepOldUntil ? application.clientSecretHash : null,
      previousSecretExpiresAt: keepOldUntil,
    });

    await recordAudit({
      req,
      action: 'admin.application.rotate_secret',
      targetType: 'application',
      targetId: id,
      metadata: { graceHours, previousSecretValidUntil: keepOldUntil?.toISOString() ?? null },
    });
    return { clientSecret, previousSecretValidUntil: keepOldUntil };
  }

  /** Ends the grace window early — the revoke button for a secret you think has leaked. */
  async revokePreviousSecret(id: number, organizationId: number, req: Request) {
    const application = await Application.findOne({ where: { id, organizationId } });
    if (!application) throw new NotFoundError('Application not found.');
    await application.update({ previousClientSecretHash: null, previousSecretExpiresAt: null });
    await recordAudit({ req, action: 'admin.application.revoke_previous_secret', targetType: 'application', targetId: id });
  }

  async remove(id: number, organizationId: number, req: Request) {
    const application = await Application.findOne({ where: { id, organizationId } });
    if (!application) throw new NotFoundError('Application not found.');
    await application.destroy();
    await recordAudit({ req, action: 'admin.application.delete', targetType: 'application', targetId: id });
  }

  /** The end users of one application — the tenant's view of "who uses my product". */
  async listEndUsers(id: number, organizationId: number) {
    await this.getOrThrow(id, organizationId);
    const links = await ApplicationUser.findAll({
      where: { applicationId: id },
      include: [User],
      order: [['createdAt', 'DESC']],
    });
    return links
      .map((link) => (link as unknown as { User?: User }).User)
      .filter((user): user is User => Boolean(user))
      .map(toPublicUser);
  }
}

export const applicationsService = new ApplicationsService();
