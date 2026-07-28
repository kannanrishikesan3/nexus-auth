import { api } from '@/lib/api-client';

export const mfaApi = {
  enable: () => api.post<{ secret: string; otpauthUrl: string; qrCodeDataUrl: string }>('/me/mfa/enable'),
  confirm: (code: string) => api.post<{ recoveryCodes: string[] }>('/me/mfa/confirm', { code }),
  disable: (password: string) => api.post<{ message: string }>('/me/mfa/disable', { password }),
  recoveryCodeCount: () => api.get<{ remaining: number }>('/me/mfa/recovery-codes'),
  regenerateRecoveryCodes: () => api.post<{ recoveryCodes: string[] }>('/me/mfa/recovery-codes/regenerate'),
};
