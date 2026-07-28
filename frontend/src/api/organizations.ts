import { api } from '@/lib/api-client';
import type { Organization } from './types';

export const organizationsApi = {
  list: () => api.get<{ data: Organization[] }>('/admin/organizations'),
  get: (id: number) => api.get<Organization>(`/admin/organizations/${id}`),
  create: (data: { name: string; slug: string; plan?: Organization['plan'] }) =>
    api.post<Organization>('/admin/organizations', data),
  update: (id: number, data: Partial<Pick<Organization, 'name' | 'plan' | 'status'>>) =>
    api.patch<Organization>(`/admin/organizations/${id}`, data),
  remove: (id: number) => api.delete<void>(`/admin/organizations/${id}`),
};
