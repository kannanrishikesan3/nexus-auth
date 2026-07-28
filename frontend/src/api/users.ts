import { api } from '@/lib/api-client';
import { toQueryString } from '@/lib/query-string';
import type { CurrentUser, Organization, Paginated, Permission, PublicUser, Role } from './types';

export interface UserRoleRow {
  id: number;
  userId: number;
  roleId: number;
  organizationId: number | null;
  Role?: Role;
  Organization?: Organization;
}

export interface UserOrganizationRow {
  id: number;
  organizationId: number;
  userId: number;
  isPrimary: boolean;
  Organization?: Organization;
}

export interface UserPermissionOverrideRow {
  id: number;
  userId: number;
  permissionId: number;
  organizationId: number | null;
  effect: 'grant' | 'deny';
  Permission?: Permission;
  Organization?: Organization;
}

export interface ListUsersParams {
  page?: number;
  pageSize?: number;
  status?: string;
  search?: string;
}

export const usersApi = {
  me: () => api.get<CurrentUser>('/me'),
  updateMyProfile: (data: Partial<Pick<PublicUser, 'name' | 'photoUrl' | 'phone' | 'company' | 'timezone' | 'locale'>>) =>
    api.patch<PublicUser>('/me/profile', data),
  requestEmailChange: (data: { newEmail: string; password: string }) =>
    api.post<{ message: string }>('/me/email/change-request', data),
  confirmEmailChange: (token: string) => api.get<PublicUser>(`/email-change/${token}`),

  list: (params: ListUsersParams = {}) => api.get<Paginated<PublicUser>>(`/admin/users${toQueryString(params)}`),
  get: (id: number) => api.get<PublicUser>(`/admin/users/${id}`),
  listRoles: (id: number) => api.get<{ data: UserRoleRow[] }>(`/admin/users/${id}/roles`),
  listOrganizations: (id: number) => api.get<{ data: UserOrganizationRow[] }>(`/admin/users/${id}/organizations`),
  listPermissionOverrides: (id: number) => api.get<{ data: UserPermissionOverrideRow[] }>(`/admin/users/${id}/permissions`),
  create: (data: { name: string; email: string; organizationId?: number; roleId?: number }) =>
    api.post<PublicUser>('/admin/users', data),
  update: (id: number, data: Partial<Pick<PublicUser, 'name' | 'phone' | 'company' | 'timezone' | 'locale'>>) =>
    api.patch<PublicUser>(`/admin/users/${id}`, data),
  remove: (id: number) => api.delete<void>(`/admin/users/${id}`),

  suspend: (id: number) => api.post<{ message: string }>(`/admin/users/${id}/suspend`),
  unsuspend: (id: number) => api.post<{ message: string }>(`/admin/users/${id}/unsuspend`),
  lock: (id: number) => api.post<{ message: string }>(`/admin/users/${id}/lock`),
  unlock: (id: number) => api.post<{ message: string }>(`/admin/users/${id}/unlock`),
  adminResetPassword: (id: number) => api.post<{ message: string }>(`/admin/users/${id}/reset-password`),
  verifyEmail: (id: number) => api.post<{ message: string }>(`/admin/users/${id}/verify-email`),
  resetMfa: (id: number) => api.post<{ message: string }>(`/admin/users/${id}/mfa/reset`),

  assignRole: (id: number, data: { roleId: number; organizationId?: number | null }) =>
    api.post<{ message: string }>(`/admin/users/${id}/roles`, data),
  removeRole: (id: number, roleId: number, organizationId: number | null) =>
    api.delete<void>(`/admin/users/${id}/roles/${roleId}${organizationId ? `?organizationId=${organizationId}` : ''}`),
  assignOrganization: (id: number, data: { organizationId: number; isPrimary?: boolean }) =>
    api.post<{ message: string }>(`/admin/users/${id}/organizations`, data),
  assignPermission: (id: number, data: { permissionId: number; organizationId?: number | null; effect?: 'grant' | 'deny' }) =>
    api.post<{ message: string }>(`/admin/users/${id}/permissions`, data),
};
