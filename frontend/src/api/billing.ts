import { api } from '@/lib/api-client';
import type { Organization } from './types';

export const billingApi = {
  get: () => api.get<{ plan: Organization['plan']; status: Organization['status'] }>('/admin/billing'),
  updateSubscription: (plan: Organization['plan']) =>
    api.patch<{ plan: Organization['plan']; status: Organization['status'] }>('/admin/billing/subscription', { plan }),
  invoices: () => api.get<{ data: unknown[] }>('/admin/billing/invoices'),
};
