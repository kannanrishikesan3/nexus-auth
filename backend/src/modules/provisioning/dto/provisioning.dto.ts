import { z } from 'zod';

export const provisionUserSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(1).max(150),
  password: z.string().min(1), // deliberately no length policy here — this mirrors a password already proven valid by the calling system, not a new one being chosen
});
export type ProvisionUserDto = z.infer<typeof provisionUserSchema>;
