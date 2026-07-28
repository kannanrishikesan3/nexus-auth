import { z } from 'zod';

export const createWebhookSchema = z.object({
  url: z.string().trim().url(),
  events: z.array(z.string()).min(1),
});
export type CreateWebhookDto = z.infer<typeof createWebhookSchema>;

export const updateWebhookSchema = z.object({
  url: z.string().trim().url().optional(),
  events: z.array(z.string()).min(1).optional(),
  enabled: z.boolean().optional(),
});
export type UpdateWebhookDto = z.infer<typeof updateWebhookSchema>;
