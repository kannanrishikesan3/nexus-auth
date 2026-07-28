import { Request } from 'express';
import { redis } from '@config/redis';
import { generateOpaqueToken } from '@common/utils/tokens';
import { encrypt } from '@common/utils/encryption';
import { BadRequestError, ForbiddenError } from '@common/errors/AppError';
import { getEffectiveAuthSettings } from '@common/utils/session-policy';
import { OAuthProvider } from '@models/oauth-account.model';
import { authRepository } from '@modules/auth/auth.repository';
import { issueSession, IssuedSession } from '@modules/auth/auth-session.service';
import { OAUTH_PROVIDERS, isProviderEnabled } from './oauth.config';

const STATE_TTL_SECONDS = 10 * 60;

export async function buildAuthorizeUrl(provider: string, redirectUri: string): Promise<string> {
  if (!isProviderEnabled(provider)) throw new BadRequestError(`OAuth provider "${provider}" is not enabled.`);
  const config = OAUTH_PROVIDERS[provider as OAuthProvider]!;

  const state = generateOpaqueToken(16);
  await redis.set(`oauth_state:${state}`, provider, 'EX', STATE_TTL_SECONDS);

  const url = new URL(config.authorizeUrl);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', config.scope);
  url.searchParams.set('state', state);
  return url.toString();
}

export async function handleOAuthCallback(
  provider: string,
  code: string,
  state: string,
  redirectUri: string,
  req: Request,
): Promise<IssuedSession> {
  const expectedProvider = await redis.get(`oauth_state:${state}`);
  if (!expectedProvider || expectedProvider !== provider) throw new BadRequestError('Invalid or expired OAuth state.');
  await redis.del(`oauth_state:${state}`);

  if (!isProviderEnabled(provider)) throw new BadRequestError(`OAuth provider "${provider}" is not enabled.`);
  const config = OAUTH_PROVIDERS[provider as OAuthProvider]!;

  const tokenResponse = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenResponse.ok) throw new BadRequestError('Failed to exchange authorization code with provider.');
  const tokenJson = (await tokenResponse.json()) as { access_token: string; refresh_token?: string };

  const profileResponse = await fetch(config.userInfoUrl, {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  if (!profileResponse.ok) throw new BadRequestError('Failed to fetch profile from provider.');
  const profile = config.mapProfile(await profileResponse.json());

  const providerKey = provider as OAuthProvider;
  let oauthAccount = await authRepository.findOAuthAccount(providerKey, profile.providerUserId);

  const user = oauthAccount
    ? await authRepository.findUserById(oauthAccount.userId)
    : await findOrCreateUserForOAuth(profile.email, profile.name);

  if (!user) throw new BadRequestError('Unable to resolve account for this provider login.');

  // Honors the tenant's "Allow social login" toggle. Checked here rather than at the /authorize
  // redirect because that's the first point where we know which tenant the person belongs to.
  const orgIdForSettings = await authRepository.primaryOrganizationId(user.id);
  const authSettings = await getEffectiveAuthSettings(orgIdForSettings);
  if (!authSettings.allowSocialLogin) {
    throw new ForbiddenError('Social login is disabled for this organization.');
  }

  if (!oauthAccount) {
    oauthAccount = await authRepository.createOAuthAccount({
      userId: user.id,
      provider: providerKey,
      providerUserId: profile.providerUserId,
      accessTokenEnc: encrypt(tokenJson.access_token),
      refreshTokenEnc: tokenJson.refresh_token ? encrypt(tokenJson.refresh_token) : null,
    });
  }

  return issueSession({ req, user, auditAction: `login.oauth.${provider}` });
}

async function findOrCreateUserForOAuth(email: string, name: string) {
  const existing = await authRepository.findUserByEmail(email);
  if (existing) return existing;

  // Social-only account: no password set (passwordHash stays null — see users.model.ts),
  // email is implicitly verified because the provider already vouched for it.
  const user = await authRepository.createUser({ name, email, passwordHash: null, status: 'active' });
  await user.update({ emailVerifiedAt: new Date() });
  await authRepository.createDefaultOrganizationForUser(user); // every user needs a home org — see repository comment
  return user;
}
