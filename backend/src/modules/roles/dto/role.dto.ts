import { z } from 'zod';

export const createRoleSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(255).optional(),
  organizationId: z.coerce.number().int().nullable().optional(),
});
export type CreateRoleDto = z.infer<typeof createRoleSchema>;

export const updateRoleSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(255).optional(),
});
export type UpdateRoleDto = z.infer<typeof updateRoleSchema>;

export const addPermissionToRoleSchema = z.object({ permissionId: z.coerce.number().int() });
export type AddPermissionToRoleDto = z.infer<typeof addPermissionToRoleSchema>;
