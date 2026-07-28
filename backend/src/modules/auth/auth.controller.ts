import { Request, Response } from 'express';
import { authService } from './auth.service';
import { IssuedSession, REFRESH_COOKIE_NAME, refreshCookieOptions } from './auth-session.service';
import { UnauthorizedError } from '@common/errors/AppError';
import { toPublicUser } from '@modules/users/user.presenter';

/**
 * The single place a session becomes an HTTP response. Exported so every login path — including
 * passkeys, which live in their own module — sets the refresh cookie and response body identically;
 * a second copy of this is how one path quietly stops honoring the cookie policy.
 */
export function sendSession(res: Response, session: IssuedSession, status = 200) {
  res.cookie(REFRESH_COOKIE_NAME, session.rawRefreshToken, refreshCookieOptions(session.refreshTokenExpiresAt));
  res.status(status).json({
    accessToken: session.accessToken,
    user: toPublicUser(session.user),
    // Set when the tenant's "Require MFA for admin roles" policy applies and this user hasn't
    // enrolled. Clients must route them to MFA setup before anything else.
    mfaEnrollmentRequired: session.mfaEnrollmentRequired,
  });
}

export class AuthController {
  async register(req: Request, res: Response) {
    await authService.register(req.body);
    res.status(201).json({ message: 'Account created. Check your email to verify your address.' });
  }

  async verifyEmail(req: Request, res: Response) {
    const session = await authService.verifyEmail(req.params.token, req);
    sendSession(res, session);
  }

  async login(req: Request, res: Response) {
    const result = await authService.login(req.body, req);
    if ('mfaRequired' in result) {
      res.status(202).json(result);
      return;
    }
    sendSession(res, result);
  }

  async verifyMfa(req: Request, res: Response) {
    const session = await authService.verifyMfaAndIssueSession(req.body, req);
    sendSession(res, session);
  }

  async refresh(req: Request, res: Response) {
    const raw = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!raw) throw new UnauthorizedError('No active session.');
    const result = await authService.refresh(raw, req);
    res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, refreshCookieOptions(result.expiresAt));
    res.status(200).json({ accessToken: result.accessToken });
  }

  async logout(req: Request, res: Response) {
    await authService.logout(req.user!.sessionId, req);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    res.status(204).send();
  }

  async logoutAll(req: Request, res: Response) {
    await authService.logoutAll(req.user!.id, req);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    res.status(204).send();
  }

  async forgotPassword(req: Request, res: Response) {
    await authService.forgotPassword(req.body);
    res.status(200).json({ message: 'If that email exists, a reset link has been sent.' });
  }

  async resetPassword(req: Request, res: Response) {
    await authService.resetPassword(req.body, req);
    res.status(200).json({ message: 'Password has been reset. Please log in again.' });
  }

  async changePassword(req: Request, res: Response) {
    await authService.changePassword(req.user!.id, req.user!.sessionId, req.body, req);
    res.status(200).json({ message: 'Password changed.' });
  }

  async magicLinkRequest(req: Request, res: Response) {
    await authService.magicLinkRequest(req.body.email);
    res.status(200).json({ message: 'If that email exists, a magic link has been sent.' });
  }

  async magicLinkVerify(req: Request, res: Response) {
    const session = await authService.magicLinkVerify(req.params.token, req);
    sendSession(res, session);
  }

  async otpRequest(req: Request, res: Response) {
    await authService.otpRequest(req.body);
    res.status(200).json({ message: 'If that account exists, a code has been sent.' });
  }

  async otpVerify(req: Request, res: Response) {
    const session = await authService.otpVerify(req.body, req.body.code, req);
    sendSession(res, session);
  }
}

export const authController = new AuthController();
