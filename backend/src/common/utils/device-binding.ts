import { Request } from 'express';
import { sha256Hex } from './tokens';

/**
 * Ties a refresh token to the device it was issued to.
 *
 * WHY NOT THE EXISTING DEVICE FINGERPRINT: `devices.fingerprint` is sha256(userAgent + ipAddress),
 * which is right for "show me my devices" but wrong as a binding key. IP changes constantly and
 * legitimately — wifi to cellular, a VPN toggling, a corporate NAT rotating — so binding on it
 * would sign people out several times a day and teach everyone to ignore the warning.
 *
 * So the binding key is the user agent alone: the part that stays put for a real user and changes
 * for an attacker replaying a stolen cookie from their own machine.
 *
 * BE CLEAR ABOUT THE STRENGTH OF THIS. It is a heuristic constraint, not a cryptographic one. An
 * attacker who copies the victim's User-Agent header along with the cookie defeats it. What it
 * actually buys is the common case — a token exfiltrated by XSS or lifted from a backup and
 * replayed from a different browser or OS — plus an audit trail when it happens. The cryptographic
 * answer is DPoP (RFC 9449), where the client proves possession of a non-extractable key on every
 * request and a stolen token is simply inert. This is the cheap 80%; DPoP is the remaining 20%.
 */

/**
 * Version numbers are stripped before hashing, and this is not cosmetic.
 *
 * Chrome ships a new major version roughly every four weeks and Safari/Edge/Firefox are no
 * different, so the raw User-Agent of a completely unchanged device changes monthly. Binding on the
 * raw string would sign the entire user base out on a browser-update cadence AND file each one as
 * suspected token theft — which is worse than not binding at all, because a tenant drowning in false
 * `refresh.device_mismatch` alerts stops reading the real ones.
 *
 * So: drop every version-bearing token, keep the rest. "Chrome/131.0 … Windows NT 10.0" and
 * "Chrome/132.0 … Windows NT 10.0" collapse to the same key, while Chrome-on-Windows and
 * Firefox-on-Linux stay distinct. That is the granularity that survives real-world churn.
 */
export function deviceBindingKey(userAgent: string | null | undefined): string {
  const normalized = (userAgent ?? 'unknown')
    .toLowerCase()
    // Drop "chrome/131.0.6778.86", "nt 10.0", "rv:109.0" — anything carrying digits.
    .replace(/[\w.:]*\d[\w.:]*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return sha256Hex(normalized || 'unknown');
}

export function requestDeviceBindingKey(req: Request): string {
  return deviceBindingKey(req.headers['user-agent'] as string | undefined);
}

/**
 * True when the request plausibly comes from the device this token was issued to.
 *
 * Unknown-vs-unknown counts as a match: server-to-server callers and curl send no User-Agent at
 * all, and refusing them would break every non-browser integration.
 */
export function isSameDevice(issuedUserAgent: string | null, req: Request): boolean {
  return deviceBindingKey(issuedUserAgent) === requestDeviceBindingKey(req);
}
