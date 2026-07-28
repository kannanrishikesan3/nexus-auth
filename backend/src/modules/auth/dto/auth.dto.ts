import { z } from 'zod';

const passwordSchema = z.string().min(12, 'Password must be at least 12 characters long.');

export const registerSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    email: z.string().trim().toLowerCase().email(),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(false),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const mfaVerifySchema = z.object({
  mfaToken: z.string().min(1),
  // 6-digit TOTP code, or a 10-character recovery code when the authenticator device is lost.
  code: z.string().min(6).max(10),
});
export type MfaVerifyDto = z.infer<typeof mfaVerifySchema>;

export const forgotPasswordSchema = z.object({ email: z.string().trim().toLowerCase().email() });
export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: passwordSchema,
});
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export const magicLinkRequestSchema = z.object({ email: z.string().trim().toLowerCase().email() });
export type MagicLinkRequestDto = z.infer<typeof magicLinkRequestSchema>;

export const otpRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().optional(),
  phone: z.string().trim().min(1).optional(),
}).refine((d) => d.email || d.phone, { message: 'email or phone is required.' });
export type OtpRequestDto = z.infer<typeof otpRequestSchema>;

export const otpVerifySchema = z.object({
  email: z.string().trim().toLowerCase().email().optional(),
  phone: z.string().trim().min(1).optional(),
  code: z.string().length(6),
}).refine((d) => d.email || d.phone, { message: 'email or phone is required.' });
export type OtpVerifyDto = z.infer<typeof otpVerifySchema>;
