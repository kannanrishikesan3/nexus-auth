import { redis } from '@config/redis';

/**
 * Instant session revocation for stateless JWTs.
 *
 * A signed access token is normally valid until its `exp` regardless of what happens server-side,
 * so logout/suspend/session-revoke used to leave a window (up to the token TTL) where the old
 * token still worked. This keeps a Redis set of revoked session ids that `authenticate` checks on
 * every request, closing that window at the cost of one Redis GET — the same lookup the
 * perm_version check already does, so no extra round-trip in practice.
 *
 * Entries expire on their own: once the longest-lived token bearing that sid would have expired
 * anyway, remembering it is pointless. TTL is generous (24h) because a tenant may configure a long
 * access-token lifetime, and an over-long entry is harmless while a too-short one reopens the hole.
 */
const REVOKED_SESSION_TTL_SECONDS = 24 * 60 * 60;

function key(sessionId: number | string): string {
  return `revoked_session:${sessionId}`;
}

export async function revokeSessionNow(sessionId: number | string): Promise<void> {
  await redis.set(key(sessionId), '1', 'EX', REVOKED_SESSION_TTL_SECONDS);
}

export async function revokeSessionsNow(sessionIds: Array<number | string>): Promise<void> {
  if (sessionIds.length === 0) return;
  const pipeline = redis.pipeline();
  for (const id of sessionIds) pipeline.set(key(id), '1', 'EX', REVOKED_SESSION_TTL_SECONDS);
  await pipeline.exec();
}

export async function isSessionRevoked(sessionId: number | string): Promise<boolean> {
  return (await redis.exists(key(sessionId))) === 1;
}
