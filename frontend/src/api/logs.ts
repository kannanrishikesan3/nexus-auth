import { api } from '@/lib/api-client';
import { toQueryString } from '@/lib/query-string';
import type { ActivityLogRow, AuditLogRow, Paginated } from './types';

export interface LogQueryParams {
  page?: number;
  pageSize?: number;
  action?: string;
  actorId?: number;
  from?: string;
  to?: string;
}

export const auditLogsApi = {
  list: (params: LogQueryParams = {}) => api.get<Paginated<AuditLogRow>>(`/admin/audit-logs${toQueryString(params)}`),
};

export const securityLogsApi = {
  list: (params: LogQueryParams = {}) => api.get<Paginated<AuditLogRow>>(`/admin/security-logs${toQueryString(params)}`),
};

export const activityLogsApi = {
  list: (params: LogQueryParams = {}) => api.get<Paginated<ActivityLogRow>>(`/me/activity${toQueryString(params)}`),
};
