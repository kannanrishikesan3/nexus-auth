import { env } from '@config/env';
import { OAuthProvider } from '@models/oauth-account.model';

export interface OAuthProviderProfile {
  providerUserId: string;
  email: string;
  name: string;
}

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scope: string;
  mapProfile: (json: any) => OAuthProviderProfile;
}

/**
 * Standard OAuth2 authorization-code + userinfo flow for five providers. Apple is intentionally
 * excluded from this generic map: Sign in with Apple requires a JWT-signed `client_secret`
 * (minted per-request from an Apple-issued private key) rather than a static secret, and returns
 * identity data in a signed `id_token` instead of a userinfo endpoint — see appleClientSecret()
 * below for the extension point.
 */
export const OAUTH_PROVIDERS: Partial<Record<OAuthProvider, OAuthProviderConfig>> = {
  google: {
    clientId: env.oauth.google.clientId,
    clientSecret: env.oauth.google.clientSecret,
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    scope: 'openid email profile',
    mapProfile: (j) => ({ providerUserId: j.sub, email: j.email, name: j.name }),
  },
  github: {
    clientId: env.oauth.github.clientId,
    clientSecret: env.oauth.github.clientSecret,
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userInfoUrl: 'https://api.github.com/user',
    scope: 'read:user user:email',
    mapProfile: (j) => ({ providerUserId: String(j.id), email: j.email, name: j.name ?? j.login }),
  },
  microsoft: {
    clientId: env.oauth.microsoft.clientId,
    clientSecret: env.oauth.microsoft.clientSecret,
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userInfoUrl: 'https://graph.microsoft.com/oidc/userinfo',
    scope: 'openid email profile',
    mapProfile: (j) => ({ providerUserId: j.sub, email: j.email, name: j.name }),
  },
  linkedin: {
    clientId: env.oauth.linkedin.clientId,
    clientSecret: env.oauth.linkedin.clientSecret,
    authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    userInfoUrl: 'https://api.linkedin.com/v2/userinfo',
    scope: 'openid email profile',
    mapProfile: (j) => ({ providerUserId: j.sub, email: j.email, name: j.name }),
  },
  facebook: {
    clientId: env.oauth.facebook.clientId,
    clientSecret: env.oauth.facebook.clientSecret,
    authorizeUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v19.0/oauth/access_token',
    userInfoUrl: 'https://graph.facebook.com/me?fields=id,name,email',
    scope: 'email public_profile',
    mapProfile: (j) => ({ providerUserId: j.id, email: j.email, name: j.name }),
  },
};

export function isProviderEnabled(provider: string): provider is keyof typeof OAUTH_PROVIDERS {
  const config = (OAUTH_PROVIDERS as Record<string, OAuthProviderConfig>)[provider];
  return Boolean(config?.clientId && config?.clientSecret);
}
