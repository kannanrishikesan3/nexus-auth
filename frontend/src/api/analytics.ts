import { api } from '@/lib/api-client';
import type { AnalyticsSummary } from './types';

export const analyticsApi = {
  summary: () => api.get<AnalyticsSummary>('/admin/analytics'),
  reports: () => api.get<{ data: { day: string; count: number }[] }>('/admin/reports'),
  integrations: () => api.get<{ data: { label: string; count: number }[] }>('/admin/analytics/integrations'),
};
