import { z } from 'zod';

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.enum(['pending_verification', 'active', 'suspended', 'locked']).optional(),
  search: z.string().trim().optional(),
});
export type ListUsersQueryDto = z.infer<typeof listUsersQuerySchema>;

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(1).max(150),
  email: z.string().trim().toLowerCase().email(),
  organizationId: z.coerce.number().int().optional(),
  roleId: z.coerce.number().int().optional(),
});
export type AdminCreateUserDto = z.infer<typeof adminCreateUserSchema>;

export const adminUpdateUserSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  company: z.string().trim().max(150).nullable().optional(),
  timezone: z.string().trim().max(64).optional(),
  locale: z.string().trim().max(10).optional(),
});
export type AdminUpdateUserDto = z.infer<typeof adminUpdateUserSchema>;

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  photoUrl: z.string().trim().url().nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  company: z.string().trim().max(150).nullable().optional(),
  timezone: z.string().trim().max(64).optional(),
  locale: z.string().trim().max(10).optional(),
});
export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

export const requestEmailChangeSchema = z.object({
  newEmail: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
export type RequestEmailChangeDto = z.infer<typeof requestEmailChangeSchema>;

export const assignRoleSchema = z.object({
  roleId: z.coerce.number().int(),
  organizationId: z.coerce.number().int().nullable().optional(),
});
export type AssignRoleDto = z.infer<typeof assignRoleSchema>;

export const assignOrganizationSchema = z.object({
  organizationId: z.coerce.number().int(),
  isPrimary: z.boolean().optional().default(false),
});
export type AssignOrganizationDto = z.infer<typeof assignOrganizationSchema>;

export const assignPermissionSchema = z.object({
  permissionId: z.coerce.number().int(),
  organizationId: z.coerce.number().int().nullable().optional(),
  effect: z.enum(['grant', 'deny']).optional().default('grant'),
});
export type AssignPermissionDto = z.infer<typeof assignPermissionSchema>;
