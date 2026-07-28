import { Request } from 'express';
import { IdentityProvider } from '@models/identity-provider.model';
import { encrypt } from '@common/utils/encryption';
import { NotFoundError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { UpsertIdentityProviderDto } from './dto/identity-provider.dto';

export class IdentityProvidersService {
  list(organizationId: number) {
    return IdentityProvider.findAll({
      where: { organizationId },
      attributes: ['id', 'organizationId', 'provider', 'clientId', 'scopes', 'enabled'], // never return clientSecretEnc
      order: [['provider', 'ASC']],
    });
  }

  async getOrThrow(id: number, organizationId: number) {
    const idp = await IdentityProvider.findOne({ where: { id, organizationId } });
    if (!idp) throw new NotFoundError('Identity provider connection not found.');
    return idp;
  }

  async upsert(organizationId: number, dto: UpsertIdentityProviderDto, req: Request) {
    const [idp] = await IdentityProvider.findOrCreate({
      where: { organizationId, provider: dto.provider },
      defaults: { organizationId, provider: dto.provider, clientId: dto.clientId, clientSecretEnc: encrypt(dto.clientSecret), scopes: dto.scopes, enabled: dto.enabled },
    });
    await idp.update({ clientId: dto.clientId, clientSecretEnc: encrypt(dto.clientSecret), scopes: dto.scopes ?? null, enabled: dto.enabled });
    await recordAudit({ req, action: 'admin.identity_provider.upsert', targetType: 'identity_provider', targetId: idp.id, metadata: { provider: dto.provider } });
    const { clientSecretEnc: _clientSecretEnc, ...safe } = idp.toJSON() as any;
    return safe;
  }

  async setEnabled(id: number, organizationId: number, enabled: boolean, req: Request) {
    const idp = await this.getOrThrow(id, organizationId);
    await idp.update({ enabled });
    await recordAudit({ req, action: 'admin.identity_provider.toggle', targetType: 'identity_provider', targetId: id, metadata: { enabled } });
    const { clientSecretEnc: _clientSecretEnc, ...safe } = idp.toJSON() as any;
    return safe;
  }

  async remove(id: number, organizationId: number, req: Request) {
    const idp = await this.getOrThrow(id, organizationId);
    await idp.destroy();
    await recordAudit({ req, action: 'admin.identity_provider.delete', targetType: 'identity_provider', targetId: id });
  }
}

export const identityProvidersService = new IdentityProvidersService();
