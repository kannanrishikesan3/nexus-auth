import { z } from 'zod';

export const createApplicationSchema = z.object({
  name: z.string().trim().min(1).max(150),
  allowedOrigins: z.string().trim().max(1000).optional(),
});
export type CreateApplicationDto = z.infer<typeof createApplicationSchema>;

export const updateApplicationSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  allowedOrigins: z.string().trim().max(1000).nullable().optional(),
  enabled: z.boolean().optional(),
});
export type UpdateApplicationDto = z.infer<typeof updateApplicationSchema>;
