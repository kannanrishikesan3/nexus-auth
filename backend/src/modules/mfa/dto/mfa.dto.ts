import { z } from 'zod';

export const mfaConfirmSchema = z.object({ code: z.string().length(6) });
export type MfaConfirmDto = z.infer<typeof mfaConfirmSchema>;

export const mfaDisableSchema = z.object({ password: z.string().min(1) });
export type MfaDisableDto = z.infer<typeof mfaDisableSchema>;
