import { Request } from 'express';
import { Webhook } from '@models/webhook.model';
import { WebhookDelivery } from '@models/webhook-delivery.model';
import { generateOpaqueToken } from '@common/utils/tokens';
import { encrypt } from '@common/utils/encryption';
import { NotFoundError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { webhookQueue } from '@jobs/queues';
import { CreateWebhookDto, UpdateWebhookDto } from './dto/webhook.dto';

export class WebhooksService {
  list(organizationId: number) {
    return Webhook.findAll({ where: { organizationId }, order: [['createdAt', 'DESC']] });
  }

  async getOrThrow(id: number, organizationId: number) {
    const webhook = await Webhook.findOne({ where: { id, organizationId } });
    if (!webhook) throw new NotFoundError('Webhook not found.');
    return webhook;
  }

  async create(organizationId: number, dto: CreateWebhookDto, req: Request) {
    const secret = generateOpaqueToken();
    const webhook = await Webhook.create({
      organizationId,
      url: dto.url,
      events: dto.events,
      secretEnc: encrypt(secret),
    });
    await recordAudit({ req, action: 'admin.webhook.create', targetType: 'webhook', targetId: webhook.id });
    // Signing secret is only ever visible in this creation response — subsequent reads omit it.
    return { ...webhook.toJSON(), secret };
  }

  async update(id: number, organizationId: number, dto: UpdateWebhookDto, req: Request) {
    const webhook = await this.getOrThrow(id, organizationId);
    await webhook.update(dto);
    await recordAudit({ req, action: 'admin.webhook.update', targetType: 'webhook', targetId: id, metadata: dto });
    return webhook;
  }

  async remove(id: number, organizationId: number, req: Request) {
    const webhook = await this.getOrThrow(id, organizationId);
    await webhook.destroy();
    await recordAudit({ req, action: 'admin.webhook.delete', targetType: 'webhook', targetId: id });
  }

  /**
   * Delivery history for one webhook — one row per ATTEMPT, so a retried event shows each try and
   * its failure reason. This is what turns "my endpoint never fired" from a guess into a diagnosis.
   */
  async listDeliveries(id: number, organizationId: number, limit = 50) {
    await this.getOrThrow(id, organizationId); // also enforces tenant ownership
    return WebhookDelivery.findAll({
      where: { webhookId: id },
      order: [['createdAt', 'DESC']],
      limit,
    });
  }

  async sendTestEvent(id: number, organizationId: number, req: Request) {
    const webhook = await this.getOrThrow(id, organizationId);
    await webhookQueue.add('dispatch-webhook', {
      organizationId,
      event: 'webhook.test',
      payload: { message: 'This is a test event from Nexus Identity.' },
      onlyWebhookId: webhook.id,
    });
    await recordAudit({ req, action: 'admin.webhook.test', targetType: 'webhook', targetId: id });
  }
}

export const webhooksService = new WebhooksService();
