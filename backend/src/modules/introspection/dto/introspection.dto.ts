import { z } from 'zod';

export const introspectSchema = z.object({ token: z.string().min(1) });
export type IntrospectDto = z.infer<typeof introspectSchema>;
