import { Router } from 'express';
import { authController } from './auth.controller';
import { authenticate } from '@middleware/authenticate.middleware';
import { identifyClientApiKey } from '@middleware/authenticate-api-key.middleware';
import { validate } from '@middleware/validate.middleware';
import { loginRateLimiterByIp, loginRateLimiterByEmail, otpRateLimiter } from '@middleware/rate-limit.middleware';
import {
  registerSchema,
  loginSchema,
  mfaVerifySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  magicLinkRequestSchema,
  otpRequestSchema,
  otpVerifySchema,
} from './dto/auth.dto';

export const authRouter = Router();

authRouter.post('/register', validate(registerSchema), (req, res) => authController.register(req, res));
authRouter.get('/verify-email/:token', (req, res) => authController.verifyEmail(req, res));

authRouter.post(
  '/login',
  identifyClientApiKey,
  loginRateLimiterByIp,
  loginRateLimiterByEmail,
  validate(loginSchema),
  (req, res) => authController.login(req, res),
);
authRouter.post('/mfa/verify', identifyClientApiKey, validate(mfaVerifySchema), (req, res) => authController.verifyMfa(req, res));

authRouter.post('/refresh', (req, res) => authController.refresh(req, res));
authRouter.post('/logout', authenticate, (req, res) => authController.logout(req, res));
authRouter.post('/logout-all', authenticate, (req, res) => authController.logoutAll(req, res));

authRouter.post('/forgot-password', validate(forgotPasswordSchema), (req, res) => authController.forgotPassword(req, res));
authRouter.post('/reset-password', validate(resetPasswordSchema), (req, res) => authController.resetPassword(req, res));
authRouter.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  (req, res) => authController.changePassword(req, res),
);

authRouter.post('/magic-link', validate(magicLinkRequestSchema), (req, res) => authController.magicLinkRequest(req, res));
authRouter.get('/magic-link/:token', (req, res) => authController.magicLinkVerify(req, res));

authRouter.post('/otp/request', otpRateLimiter, validate(otpRequestSchema), (req, res) => authController.otpRequest(req, res));
authRouter.post('/otp/verify', validate(otpVerifySchema), (req, res) => authController.otpVerify(req, res));
