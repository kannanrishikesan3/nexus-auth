import { api } from '@/lib/api-client';
import type { ApplicationCreated, ApplicationRow, PublicUser } from './types';

export const applicationsApi = {
  list: () => api.get<{ data: ApplicationRow[] }>('/admin/applications'),
  get: (id: number) => api.get<ApplicationRow>(`/admin/applications/${id}`),
  endUsers: (id: number) => api.get<{ data: PublicUser[] }>(`/admin/applications/${id}/users`),
  create: (data: { name: string; allowedOrigins?: string }) => api.post<ApplicationCreated>('/admin/applications', data),
  update: (id: number, data: { name?: string; allowedOrigins?: string | null; enabled?: boolean }) =>
    api.patch<ApplicationRow>(`/admin/applications/${id}`, data),
  rotateSecret: (id: number) => api.post<{ clientSecret: string }>(`/admin/applications/${id}/rotate-secret`),
  remove: (id: number) => api.delete<void>(`/admin/applications/${id}`),
};
