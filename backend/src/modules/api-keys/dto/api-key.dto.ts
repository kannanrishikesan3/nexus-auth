import { z } from 'zod';

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(150),
  scopes: z.array(z.string()).min(1),
});
export type CreateApiKeyDto = z.infer<typeof createApiKeySchema>;
