import { api } from '@/lib/api-client';
import type { WebhookCreated, WebhookRow } from './types';

export const webhooksApi = {
  list: () => api.get<{ data: WebhookRow[] }>('/admin/webhooks'),
  create: (data: { url: string; events: string[] }) => api.post<WebhookCreated>('/admin/webhooks', data),
  update: (id: number, data: { url?: string; events?: string[]; enabled?: boolean }) =>
    api.patch<WebhookRow>(`/admin/webhooks/${id}`, data),
  remove: (id: number) => api.delete<void>(`/admin/webhooks/${id}`),
  test: (id: number) => api.post<{ message: string }>(`/admin/webhooks/${id}/test`),
};
