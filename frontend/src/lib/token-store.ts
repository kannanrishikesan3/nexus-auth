/**
 * Access token lives in memory only — never localStorage — so an XSS payload can't read it off
 * disk. AuthContext is the source of truth for React re-renders; this module lets the plain
 * (non-React) api-client read/write the same value without a import cycle back into context.
 */
let accessToken: string | null = null;
type Listener = (token: string | null) => void;
const listeners = new Set<Listener>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
  listeners.forEach((listener) => listener(token));
}

export function subscribeAccessToken(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const SESSION_EXPIRED_EVENT = 'nexus:session-expired';

export function notifySessionExpired(): void {
  setAccessToken(null);
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}
