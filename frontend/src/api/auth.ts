import { api } from '@/lib/api-client';
import type { PublicUser } from './types';

export interface LoginResult {
  accessToken: string;
  user: PublicUser;
  /** Tenant requires MFA for this user's role and they haven't enrolled — route them to setup. */
  mfaEnrollmentRequired?: boolean;
}
export interface MfaRequiredResult {
  mfaRequired: true;
  mfaToken: string;
}

export const authApi = {
  register: (data: { name: string; email: string; password: string; confirmPassword: string }) =>
    api.post<{ message: string }>('/auth/register', data),

  verifyEmail: (token: string) => api.get<LoginResult>(`/auth/verify-email/${token}`),

  login: (data: { email: string; password: string; rememberMe: boolean }) =>
    api.post<LoginResult | MfaRequiredResult>('/auth/login', data),

  verifyMfa: (data: { mfaToken: string; code: string }) => api.post<LoginResult>('/auth/mfa/verify', data),

  logout: () => api.post<void>('/auth/logout'),
  logoutAll: () => api.post<void>('/auth/logout-all'),

  forgotPassword: (email: string) => api.post<{ message: string }>('/auth/forgot-password', { email }),
  resetPassword: (data: { token: string; newPassword: string }) => api.post<{ message: string }>('/auth/reset-password', data),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post<{ message: string }>('/auth/change-password', data),

  magicLinkRequest: (email: string) => api.post<{ message: string }>('/auth/magic-link', { email }),
  magicLinkVerify: (token: string) => api.get<LoginResult>(`/auth/magic-link/${token}`),

  otpRequest: (data: { email?: string; phone?: string }) => api.post<{ message: string }>('/auth/otp/request', data),
  otpVerify: (data: { email?: string; phone?: string; code: string }) => api.post<LoginResult>('/auth/otp/verify', data),

  oauthUrl: (provider: string) => `${import.meta.env.VITE_API_URL ?? '/api/v1'}/auth/oauth/${provider}`,
};

export function isMfaRequired(result: LoginResult | MfaRequiredResult): result is MfaRequiredResult {
  return 'mfaRequired' in result;
}
