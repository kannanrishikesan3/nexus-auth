import * as dotenv from 'dotenv';
import { readSecret, assertProductionSecrets } from './secrets';
import { deriveUrls, assertProductionUrls } from './urls';
dotenv.config();

// One public URL drives the RP ID, cookie domain and WebAuthn origins — see config/urls.ts for why
// four independent localhost defaults was a trap rather than flexibility.
const urls = deriveUrls(process.env);
const nodeEnv = process.env.NODE_ENV ?? 'development';

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),

  db: {
    host: required('DB_HOST', 'localhost'),
    port: Number(process.env.DB_PORT ?? 3306),
    name: required('DB_NAME', 'nexus_identity'),
    user: required('DB_USER', 'nexus'),
    password: process.env.DB_PASSWORD ?? '',
  },

  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),

  jwt: {
    // Accepts JWT_PRIVATE_KEY_FILE from a Docker/K8s/SOPS/Vault-agent secret mount, so the key
    // never has to sit in .env in production. See config/secrets.ts.
    privateKey: readSecret('JWT_PRIVATE_KEY', { fallback: '', unescapeNewlines: true }),
    publicKey: readSecret('JWT_PUBLIC_KEY', { fallback: '', unescapeNewlines: true }),
    accessTtlMin: Number(process.env.JWT_ACCESS_TTL_MIN ?? 15),
    // Comma-separated PEMs of keys that no longer sign but must still verify until the last token
    // they signed expires. See config/signing-keys.ts for the rotation procedure.
    retiredPublicKeys: (process.env.JWT_RETIRED_PUBLIC_KEYS ?? '').replace(/\\n/g, '\n'),
    issuer: process.env.JWT_ISSUER ?? 'nexus-identity',
    audience: process.env.JWT_AUDIENCE ?? 'nexus-identity-api',
  },

  refreshToken: {
    ttlDaysRememberMe: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
    ttlDaysSession: Number(process.env.REFRESH_TOKEN_TTL_DAYS_SESSION ?? 7),
  },

  cookieDomain: urls.cookieDomain,
  frontendUrl: urls.appUrl,

  webauthn: {
    /**
     * The Relying Party ID: a registrable domain that the sign-in origin is equal to or a subdomain
     * of. This is the value a passkey is permanently bound to — get it wrong and every registered
     * credential stops working, because the browser refuses to release a credential to an origin
     * that does not match. Use the apex domain (example.com), never a full URL and never a port.
     */
    rpId: urls.rpId,
    rpName: process.env.WEBAUTHN_RP_NAME ?? 'Nexus Identity',
    /**
     * Exact origins allowed to complete a ceremony, scheme and port included. Verified against the
     * origin the browser signed, which is what makes a look-alike domain useless to a phisher — so
     * this list must never be widened to satisfy a convenience.
     */
    origins: urls.webauthnOrigins,
  },
  // Every browser origin allowed to call this API directly (our own frontend + any integrating
  // product testing/using Nexus login from its own browser pages). Comma-separated.
  allowedOrigins: [
    process.env.FRONTEND_URL ?? 'http://localhost:4200',
    ...(process.env.ADDITIONAL_CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
  ],
  // Decrypts stored TOTP seeds and third-party OAuth tokens. A leak here is worse than a leaked
  // signing key: signing keys are now rotatable, but data already encrypted with this cannot be
  // un-leaked. Use ENCRYPTION_KEY_FILE in production.
  encryptionKey: readSecret('ENCRYPTION_KEY', { fallback: 'dev-only-insecure-key-please-override-32b' }),

  oauth: {
    google: { clientId: process.env.GOOGLE_CLIENT_ID ?? '', clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '' },
    github: { clientId: process.env.GITHUB_CLIENT_ID ?? '', clientSecret: process.env.GITHUB_CLIENT_SECRET ?? '' },
    microsoft: { clientId: process.env.MICROSOFT_CLIENT_ID ?? '', clientSecret: process.env.MICROSOFT_CLIENT_SECRET ?? '' },
    apple: { clientId: process.env.APPLE_CLIENT_ID ?? '', clientSecret: process.env.APPLE_CLIENT_SECRET ?? '' },
    linkedin: { clientId: process.env.LINKEDIN_CLIENT_ID ?? '', clientSecret: process.env.LINKEDIN_CLIENT_SECRET ?? '' },
    facebook: { clientId: process.env.FACEBOOK_CLIENT_ID ?? '', clientSecret: process.env.FACEBOOK_CLIENT_SECRET ?? '' },
  },

  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? '',
    password: process.env.SMTP_PASSWORD ?? '',
    from: process.env.SMTP_FROM ?? 'Nexus Identity <no-reply@nexus-identity.local>',
  },
  resend: {
    apiKey: process.env.RESEND_API_KEY ?? '',
    // Resend's shared test sender — works with zero setup but only reliably delivers to the
    // email address on the Resend account itself. Verify a domain and set EMAIL_FROM to send
    // to arbitrary recipients.
    from: process.env.EMAIL_FROM ?? 'Nexus Identity <onboarding@resend.dev>',
  },
  sms: {
    apiKey: process.env.SMS_PROVIDER_API_KEY ?? '',
    url: process.env.SMS_PROVIDER_URL ?? '',
  },
};

// Fail the boot rather than serve traffic misconfigured. Both of these catch the mistakes that are
// silent in the moment and expensive later — a development key in production, or a passkey RP ID
// that will invalidate every credential when it is corrected.
assertProductionUrls(nodeEnv, urls);
assertProductionSecrets(nodeEnv, {
  JWT_PRIVATE_KEY: env.jwt.privateKey,
  ENCRYPTION_KEY: env.encryptionKey,
});
