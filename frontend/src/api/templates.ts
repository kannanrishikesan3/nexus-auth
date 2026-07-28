import { api } from '@/lib/api-client';
import type { EmailTemplateRow } from './types';

export const templatesApi = {
  list: () => api.get<{ data: EmailTemplateRow[] }>('/admin/templates'),
  emails: () => api.get<{ data: EmailTemplateRow[] }>('/admin/emails'),
  sms: () => api.get<{ data: EmailTemplateRow[] }>('/admin/sms'),
  upsert: (data: { type: string; subject: string; bodyHtml: string }) =>
    api.post<EmailTemplateRow>('/admin/templates', data),
  update: (id: number, data: { type: string; subject: string; bodyHtml: string }) =>
    api.patch<EmailTemplateRow>(`/admin/templates/${id}`, data),
  remove: (id: number) => api.delete<void>(`/admin/templates/${id}`),
};
