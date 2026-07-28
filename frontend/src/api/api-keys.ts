import { api } from '@/lib/api-client';
import type { ApiKeyCreated, ApiKeyRow } from './types';

function makeApiKeysApi(basePath: string) {
  return {
    list: () => api.get<{ data: ApiKeyRow[] }>(basePath),
    create: (data: { name: string; scopes: string[] }) => api.post<ApiKeyCreated>(basePath, data),
    revoke: (id: number) => api.delete<void>(`${basePath}/${id}`),
  };
}

export const apiKeysApi = makeApiKeysApi('/admin/api-keys');
export const myApiKeysApi = makeApiKeysApi('/me/api-keys');
