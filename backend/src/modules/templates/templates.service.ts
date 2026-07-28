import { Request } from 'express';
import { EmailTemplate } from '@models/email-template.model';
import { NotFoundError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { UpsertTemplateDto } from './dto/template.dto';

export class TemplatesService {
  /** organizationId null falls back to the platform-default template for that type. */
  list(organizationId: number | null) {
    return EmailTemplate.findAll({
      where: { organizationId: organizationId ?? undefined },
      order: [['type', 'ASC']],
    });
  }

  async getOrThrow(id: number) {
    const template = await EmailTemplate.findByPk(id);
    if (!template) throw new NotFoundError('Template not found.');
    return template;
  }

  async upsert(organizationId: number | null, dto: UpsertTemplateDto, req: Request) {
    const [template] = await EmailTemplate.findOrCreate({
      where: { organizationId, type: dto.type },
      defaults: { organizationId, type: dto.type, subject: dto.subject, bodyHtml: dto.bodyHtml },
    });
    await template.update({ subject: dto.subject, bodyHtml: dto.bodyHtml });
    await recordAudit({ req, action: 'admin.template.upsert', targetType: 'email_template', targetId: template.id });
    return template;
  }

  async remove(id: number, req: Request) {
    const template = await this.getOrThrow(id);
    await template.destroy();
    await recordAudit({ req, action: 'admin.template.delete', targetType: 'email_template', targetId: id });
  }
}

export const templatesService = new TemplatesService();
