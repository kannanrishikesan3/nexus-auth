import { Request } from 'express';
import { Op } from 'sequelize';
import { ApiKey } from '@models/api-key.model';
import { generateOpaqueToken, sha256Hex } from '@common/utils/tokens';
import { NotFoundError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { CreateApiKeyDto } from './dto/api-key.dto';

const KEY_PREFIX = 'nk_live_';

export class ApiKeysService {
  list(organizationId: number, userId?: number) {
    return ApiKey.findAll({
      where: { organizationId, revokedAt: { [Op.is]: null }, ...(userId ? { userId } : {}) },
      order: [['createdAt', 'DESC']],
    });
  }

  /** Full key is returned exactly once, at creation — only the SHA-256 hash is persisted. */
  async create(organizationId: number, userId: number, dto: CreateApiKeyDto, req: Request) {
    const secret = generateOpaqueToken(24);
    const fullKey = `${KEY_PREFIX}${secret}`;
    const record = await ApiKey.create({
      organizationId,
      userId,
      name: dto.name,
      keyPrefix: fullKey.slice(0, 12),
      keyHash: sha256Hex(fullKey),
      scopes: dto.scopes.join(','),
    });
    await recordAudit({ req, action: 'admin.api_key.create', targetType: 'api_key', targetId: record.id });
    return { id: record.id, name: record.name, keyPrefix: record.keyPrefix, fullKey };
  }

  async revoke(id: number, organizationId: number, req: Request) {
    const key = await ApiKey.findOne({ where: { id, organizationId } });
    if (!key) throw new NotFoundError('API key not found.');
    await key.update({ revokedAt: new Date() });
    await recordAudit({ req, action: 'admin.api_key.revoke', targetType: 'api_key', targetId: id });
  }
}

export const apiKeysService = new ApiKeysService();
