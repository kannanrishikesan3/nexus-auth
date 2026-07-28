import { z } from 'zod';

export const upsertIdentityProviderSchema = z.object({
  provider: z.enum(['google', 'github', 'microsoft', 'apple', 'linkedin', 'facebook']),
  clientId: z.string().trim().min(1),
  clientSecret: z.string().trim().min(1),
  scopes: z.string().trim().optional(),
  enabled: z.boolean().optional().default(true),
});
export type UpsertIdentityProviderDto = z.infer<typeof upsertIdentityProviderSchema>;

export const toggleIdentityProviderSchema = z.object({ enabled: z.boolean() });
