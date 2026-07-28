import { Request } from 'express';
import { redis } from '@config/redis';
import { PasswordPolicy } from '@models/password-policy.model';
import { SessionPolicy } from '@models/session-policy.model';
import { recordAudit } from '@middleware/audit-log.middleware';
import { PasswordPolicyDto, SessionPolicyDto } from './dto/policy.dto';

/** Both cache keys, so a policy edit takes effect on the next login rather than after a TTL. */
async function invalidatePolicyCache(organizationId: number) {
  await redis.del(`policy:${organizationId}`, `lockout-policy:${organizationId}`);
}

export class PoliciesService {
  async getPasswordPolicy(organizationId: number) {
    const [policy] = await PasswordPolicy.findOrCreate({ where: { organizationId }, defaults: { organizationId } });
    return policy;
  }

  async updatePasswordPolicy(organizationId: number, dto: PasswordPolicyDto, req: Request) {
    const policy = await this.getPasswordPolicy(organizationId);
    await policy.update(dto);
    await invalidatePolicyCache(organizationId);
    await recordAudit({ req, action: 'admin.password_policy.update', targetType: 'organization', targetId: organizationId, metadata: dto });
    return policy;
  }

  async getSessionPolicy(organizationId: number) {
    const [policy] = await SessionPolicy.findOrCreate({ where: { organizationId }, defaults: { organizationId } });
    return policy;
  }

  async updateSessionPolicy(organizationId: number, dto: SessionPolicyDto, req: Request) {
    const policy = await this.getSessionPolicy(organizationId);
    await policy.update(dto);
    await invalidatePolicyCache(organizationId);
    await recordAudit({ req, action: 'admin.session_policy.update', targetType: 'organization', targetId: organizationId, metadata: dto });
    return policy;
  }
}

export const policiesService = new PoliciesService();
