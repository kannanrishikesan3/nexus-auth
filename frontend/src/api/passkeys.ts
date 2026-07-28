import { startRegistration, startAuthentication, browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { api } from '@/lib/api-client';
import type { LoginResult } from './auth';

export interface PasskeyRow {
  id: number;
  name: string;
  /** Synced to a cloud keychain rather than bound to this one device — changes recovery advice. */
  backedUp: boolean;
  transports: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

/** Older browsers and some embedded webviews have no WebAuthn at all — hide the UI rather than fail. */
export const passkeysSupported = () => browserSupportsWebAuthn();

export const passkeysApi = {
  list: () => api.get<{ data: PasskeyRow[] }>('/me/passkeys'),

  /**
   * Registration is a browser ceremony, not a request: the server issues options, the browser
   * prompts for Touch ID / Windows Hello / a security key, and the signed result goes back. The
   * private key never leaves the authenticator, so there is nothing here for us to store or leak.
   */
  async register(name?: string): Promise<PasskeyRow> {
    const options = await api.post<Parameters<typeof startRegistration>[0]['optionsJSON']>(
      '/me/passkeys/register/options',
      {},
    );
    const response = await startRegistration({ optionsJSON: options });
    return api.post<PasskeyRow>('/me/passkeys/register/verify', { response, name });
  },

  rename: (id: number, name: string) => api.patch<PasskeyRow>(`/me/passkeys/${id}`, { name }),
  remove: (id: number) => api.delete<void>(`/me/passkeys/${id}`),

  /**
   * Signing in. `email` is optional: omit it and the browser offers whichever passkey it holds for
   * this site, so the user needs neither a username nor a password.
   *
   * The assertion is signed over the origin the browser actually connected to, which is what makes
   * this phishing-resistant — a look-alike domain gets a signature no one will accept.
   */
  async login(email?: string): Promise<LoginResult> {
    const { ceremonyId, options } = await api.post<{
      ceremonyId: string;
      options: Parameters<typeof startAuthentication>[0]['optionsJSON'];
    }>('/auth/passkey/options', email ? { email } : {});
    const response = await startAuthentication({ optionsJSON: options });
    return api.post<LoginResult>('/auth/passkey/verify', { ceremonyId, response });
  },
};

/**
 * WebAuthn rejections are DOMExceptions with names, not messages worth showing. Translate the two
 * that actually happen; anything else is genuinely unexpected.
 */
export function passkeyErrorMessage(err: unknown, fallback: string): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === 'NotAllowedError') return 'Cancelled, or it timed out. Please try again.';
  if (name === 'InvalidStateError') return 'This device already has a passkey for your account.';
  return err instanceof Error ? err.message : fallback;
}
