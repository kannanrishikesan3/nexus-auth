import { api } from '@/lib/api-client';
import type { DeviceRow } from './types';

export const devicesApi = {
  list: () => api.get<{ data: DeviceRow[] }>('/me/devices'),
  revoke: (id: number) => api.delete<void>(`/me/devices/${id}`),
};
