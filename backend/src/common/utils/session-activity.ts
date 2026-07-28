import { redis } from '@config/redis';
import { Session } from '@models/session.model';
import { getEffectiveSessionPolicy } from './session-policy';

/**
 * Keeps `sessions.last_active_at` honest, and answers "has this session gone idle?".
 *
 * The idle timeout used to advance only when a token was refreshed. That works for Nexus's own
 * frontend, which refreshes on a timer, but it is wrong for an integrated product: its users are
 * active against ITS endpoints, and Nexus only hears about them when it's asked to introspect a
 * token. Left as it was, a person clicking around a customer's product looked idle to Nexus and got
 * signed out mid-session — while a tenant who set a 60-minute idle timeout actually got
 * "60 minutes without a token refresh", which is a different rule than the one on the page.
 *
 * So every point where Nexus sees a session in use touches it: its own authenticated requests and
 * /introspect calls from integrated products alike.
 */

/**
 * How long to skip redundant writes. An idle timeout is measured in minutes, so a last-active value
 * that lags by up to 30s costs nothing, and this collapses a page's worth of parallel requests into
 * a single UPDATE.
 */
const TOUCH_THROTTLE_SECONDS = 30;

/** Fire-and-forget: never let activity bookkeeping fail the request it belongs to. */
export async function touchSessionActivity(sessionId: number | string): Promise<void> {
  try {
    const throttleKey = `session-touched:${sessionId}`;
    // NX+EX: the first caller in the window wins and writes; the rest get null and skip.
    const won = await redis.set(throttleKey, '1', 'EX', TOUCH_THROTTLE_SECONDS, 'NX');
    if (won !== 'OK') return;

    await Session.update({ lastActiveAt: new Date() }, { where: { id: Number(sessionId) } });
  } catch {
    /* activity tracking is best-effort */
  }
}

/**
 * True when this session has been untouched for longer than the tenant allows. Checked wherever a
 * session is presented, so the timeout applies to integrated products too — not just at refresh.
 *
 * Reads the throttle key first so it agrees with what touchSessionActivity() would have written:
 * without that, a session touched 5s ago but not yet flushed to the database could read as idle.
 */
export async function isSessionIdle(sessionId: number | string, organizationId: number | null): Promise<boolean> {
  try {
    const policy = await getEffectiveSessionPolicy(organizationId);
    if (policy.idleTimeoutMinutes <= 0) return false;

    if (await redis.exists(`session-touched:${sessionId}`)) return false;

    const session = await Session.findByPk(Number(sessionId), { attributes: ['id', 'lastActiveAt'] });
    if (!session) return false; // absent session is someone else's problem (an invalid sid → 401 anyway)

    return Date.now() - new Date(session.lastActiveAt).getTime() > policy.idleTimeoutMinutes * 60_000;
  } catch {
    // Fail open on infrastructure errors: signing everyone out because Redis blinked is worse than
    // extending a session by one request. A genuinely revoked session is caught by other checks.
    return false;
  }
}
