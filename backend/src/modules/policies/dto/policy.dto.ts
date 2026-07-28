import { z } from 'zod';

export const passwordPolicySchema = z.object({
  minLength: z.coerce.number().int().min(8).max(128).optional(),
  requireUpper: z.boolean().optional(),
  requireNumber: z.boolean().optional(),
  requireSymbol: z.boolean().optional(),
  historyCount: z.coerce.number().int().min(0).max(24).optional(),
  maxAgeDays: z.coerce.number().int().min(0).nullable().optional(),
  maxAttempts: z.coerce.number().int().min(1).max(20).optional(),
  lockoutMinutes: z.coerce.number().int().min(1).max(1440).optional(),
});
export type PasswordPolicyDto = z.infer<typeof passwordPolicySchema>;

export const sessionPolicySchema = z.object({
  accessTokenTtlMinutes: z.coerce.number().int().min(1).max(1440).optional(),
  refreshTokenTtlDays: z.coerce.number().int().min(1).max(365).optional(),
  idleTimeoutMinutes: z.coerce.number().int().min(1).max(10080).optional(),
  concurrentSessionLimit: z.coerce.number().int().min(1).nullable().optional(),
});
export type SessionPolicyDto = z.infer<typeof sessionPolicySchema>;
