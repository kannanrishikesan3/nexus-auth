import { api } from '@/lib/api-client';
import type { SessionRow } from './types';

export const sessionsApi = {
  list: () => api.get<{ data: SessionRow[] }>('/me/sessions'),
  revoke: (id: number) => api.delete<void>(`/me/sessions/${id}`),
};
