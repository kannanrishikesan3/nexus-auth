import { Request, Response } from 'express';
import { env } from '@config/env';
import { REFRESH_COOKIE_NAME, refreshCookieOptions } from '@modules/auth/auth-session.service';
import { buildAuthorizeUrl, handleOAuthCallback } from './oauth.service';
import { BadRequestError } from '@common/errors/AppError';

function redirectUriFor(req: Request): string {
  return `${req.protocol}://${req.get('host')}/api/v1/auth/oauth/${req.params.provider}/callback`;
}

export class OAuthController {
  async redirect(req: Request, res: Response) {
    const url = await buildAuthorizeUrl(req.params.provider, redirectUriFor(req));
    res.redirect(url);
  }

  async callback(req: Request, res: Response) {
    const { code, state } = req.query as { code?: string; state?: string };
    if (!code || !state) throw new BadRequestError('Missing code or state from provider redirect.');

    const session = await handleOAuthCallback(req.params.provider, code, state, redirectUriFor(req), req);
    res.cookie(REFRESH_COOKIE_NAME, session.rawRefreshToken, refreshCookieOptions(session.refreshTokenExpiresAt));

    // The SPA can't read the httpOnly cookie or an Authorization header off a 302, so the
    // access token rides in the redirect fragment; app.config.ts's initializer picks it up
    // once on load and then only ever talks to the API with it in memory.
    res.redirect(`${env.frontendUrl}/auth/oauth/complete#accessToken=${encodeURIComponent(session.accessToken)}`);
  }
}

export const oauthController = new OAuthController();
