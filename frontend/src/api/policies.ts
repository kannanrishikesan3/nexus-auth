import { api } from '@/lib/api-client';
import type { AuthSettingsData, PasswordPolicy, SessionPolicy } from './types';

export const passwordPolicyApi = {
  get: () => api.get<PasswordPolicy>('/admin/password-policies'),
  update: (data: Partial<Omit<PasswordPolicy, 'organizationId'>>) => api.patch<PasswordPolicy>('/admin/password-policies', data),
};

export const sessionPolicyApi = {
  get: () => api.get<SessionPolicy>('/admin/session-policies'),
  update: (data: Partial<Omit<SessionPolicy, 'organizationId'>>) => api.patch<SessionPolicy>('/admin/session-policies', data),
};

export const authSettingsApi = {
  get: () => api.get<AuthSettingsData>('/admin/auth-settings'),
  update: (data: Partial<Omit<AuthSettingsData, 'organizationId'>>) => api.patch<AuthSettingsData>('/admin/auth-settings', data),
};
