import { api } from '@/lib/api-client';
import type { NotificationRow } from './types';

export const notificationsApi = {
  list: () => api.get<{ data: NotificationRow[] }>('/me/notifications'),
  markRead: (id: number) => api.patch<NotificationRow>(`/me/notifications/${id}/read`),
};
