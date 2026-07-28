/**
 * Every URL-derived value comes from one place.
 *
 * These used to be four independent settings — FRONTEND_URL, COOKIE_DOMAIN, WEBAUTHN_RP_ID and
 * WEBAUTHN_ORIGINS — each defaulting to some flavour of localhost. Four chances to get a deploy
 * wrong, and one of them is unforgiving: a passkey is permanently bound to the RP ID it was
 * registered under. Ship with the wrong one, correct it later, and every passkey your users
 * registered in between is dead, because the browser refuses to release a credential to a
 * non-matching origin. There is no migration for that.
 *
 * So: set PUBLIC_APP_URL, and the RP ID, cookie domain and allowed origins are derived from it.
 * Individual overrides still exist for the cases that genuinely need them (a console on a different
 * host from the API), but the default is a single value that cannot disagree with itself.
 */

export interface DerivedUrls {
  /** Where the user-facing console lives, e.g. https://id.example.com */
  appUrl: string;
  /** WebAuthn Relying Party ID — a registrable domain, no scheme, no port. */
  rpId: string;
  /** Cookie Domain attribute. */
  cookieDomain: string;
  /** Exact origins allowed to complete a WebAuthn ceremony. */
  webauthnOrigins: string[];
}

/**
 * Reduces a hostname to its registrable domain, which is what the RP ID must be.
 *
 * "id.example.com" → "example.com", so a passkey registered on the console also works if you later
 * add a second sign-in host under the same domain. Deliberately simple: full Public Suffix List
 * handling is overkill here, and the two cases that matter are handled — a bare host (localhost) is
 * returned as-is, and a two-part public suffix (example.co.uk) keeps three labels.
 *
 * If your domain doesn't reduce correctly, set WEBAUTHN_RP_ID explicitly. Getting this wrong is
 * expensive, so it is worth checking against a real registration once before you launch.
 */
export function registrableDomain(hostname: string): string {
  const labels = hostname.split('.');
  if (labels.length <= 2) return hostname; // localhost, example.com

  const TWO_PART_SUFFIXES = ['co.uk', 'com.au', 'co.in', 'co.jp', 'com.br', 'co.nz', 'org.uk', 'ac.uk'];
  const lastTwo = labels.slice(-2).join('.');
  return TWO_PART_SUFFIXES.includes(lastTwo) ? labels.slice(-3).join('.') : lastTwo;
}

/**
 * Treats a blank value as unset.
 *
 * `??` alone is wrong here, and dangerously so: `WEBAUTHN_RP_ID=` in an env file, or a CI variable
 * that resolved to nothing, is an empty string rather than undefined — so `??` accepts it and the RP
 * ID becomes "". Passkeys then fail for everyone with no obvious cause. Deploy tooling produces
 * blank variables constantly, so every override below has to go through this.
 */
function envOr(value: string | undefined, fallback: string): string {
  return value?.trim() ? value.trim() : fallback;
}

export function deriveUrls(processEnv: NodeJS.ProcessEnv): DerivedUrls {
  const appUrl = envOr(processEnv.PUBLIC_APP_URL, envOr(processEnv.FRONTEND_URL, 'http://localhost:4200')).replace(
    /\/+$/,
    '',
  );

  let parsed: URL;
  try {
    parsed = new URL(appUrl);
  } catch {
    throw new Error(`PUBLIC_APP_URL is not a valid URL: "${appUrl}"`);
  }

  const rpId = envOr(processEnv.WEBAUTHN_RP_ID, registrableDomain(parsed.hostname));

  // Origins must be exact, scheme and port included, because that is what the browser signs. The
  // app's own origin is always allowed; anything else has to be listed deliberately — widening this
  // for convenience is precisely how you hand a phisher a usable origin.
  const extraOrigins = envOr(processEnv.WEBAUTHN_ORIGINS, '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return {
    appUrl,
    rpId,
    cookieDomain: envOr(processEnv.COOKIE_DOMAIN, parsed.hostname),
    webauthnOrigins: [...new Set([parsed.origin, ...extraOrigins])],
  };
}

/**
 * Catches the deploy mistakes that are cheap to make and expensive to discover. Called at startup so
 * a misconfiguration is a failed boot rather than a user-visible failure hours later.
 */
export function assertProductionUrls(nodeEnv: string, urls: DerivedUrls): void {
  if (nodeEnv !== 'production') return;

  const problems: string[] = [];
  if (!urls.appUrl.startsWith('https://')) {
    // Not pedantry: WebAuthn requires a secure context, and refresh cookies are marked Secure —
    // over plain HTTP the browser drops them and every session silently fails to persist.
    problems.push(`PUBLIC_APP_URL must be https in production (got ${urls.appUrl})`);
  }
  // Empty is checked first and explicitly: an empty RP ID passes every other test here while
  // breaking passkeys for everyone, which is the worst combination.
  if (!urls.rpId || urls.rpId === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(urls.rpId)) {
    problems.push(`WebAuthn RP ID resolved to "${urls.rpId}" — passkeys need a real domain`);
  }
  const insecure = urls.webauthnOrigins.filter((o) => o.startsWith('http://'));
  if (insecure.length) problems.push(`insecure WebAuthn origins configured: ${insecure.join(', ')}`);

  if (problems.length) {
    throw new Error(`Refusing to start in production:\n  - ${problems.join('\n  - ')}`);
  }
}
