import { api } from '@/lib/api-client';
import type { IdentityProviderRow } from './types';

export const identityProvidersApi = {
  list: () => api.get<{ data: IdentityProviderRow[] }>('/admin/identity-providers'),
  upsert: (data: { provider: string; clientId: string; clientSecret: string; scopes?: string; enabled?: boolean }) =>
    api.post<IdentityProviderRow>('/admin/identity-providers', data),
  setEnabled: (id: number, enabled: boolean) => api.patch<IdentityProviderRow>(`/admin/identity-providers/${id}`, { enabled }),
  remove: (id: number) => api.delete<void>(`/admin/identity-providers/${id}`),
};

export const oauthProvidersApi = {
  list: () => api.get<{ data: IdentityProviderRow[] }>('/admin/oauth-providers'),
  setEnabled: (id: number, enabled: boolean) => api.patch<IdentityProviderRow>(`/admin/oauth-providers/${id}`, { enabled }),
};
