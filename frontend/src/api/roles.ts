import { api } from '@/lib/api-client';
import type { Permission, Role } from './types';

export const rolesApi = {
  list: () => api.get<{ data: Role[] }>('/admin/roles'),
  get: (id: number) => api.get<Role>(`/admin/roles/${id}`),
  create: (data: { name: string; description?: string; organizationId?: number | null }) =>
    api.post<Role>('/admin/roles', data),
  update: (id: number, data: { name?: string; description?: string }) => api.patch<Role>(`/admin/roles/${id}`, data),
  remove: (id: number) => api.delete<void>(`/admin/roles/${id}`),
  addPermission: (id: number, permissionId: number) =>
    api.post<{ message: string }>(`/admin/roles/${id}/permissions`, { permissionId }),
  removePermission: (id: number, permissionId: number) => api.delete<void>(`/admin/roles/${id}/permissions/${permissionId}`),
};

export const permissionsApi = {
  list: () => api.get<{ data: Permission[] }>('/admin/permissions'),
};
