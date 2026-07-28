import { z } from 'zod';

export const upsertTemplateSchema = z.object({
  type: z.string().trim().min(1).max(75),
  subject: z.string().trim().min(1).max(255),
  bodyHtml: z.string().min(1),
});
export type UpsertTemplateDto = z.infer<typeof upsertTemplateSchema>;
