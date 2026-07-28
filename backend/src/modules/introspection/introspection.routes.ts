import { Router } from 'express';
import { verifyAccessToken } from '@config/jwt';
import { redis } from '@config/redis';
import { authenticateApplicationOrApiKey } from '@middleware/authenticate-application.middleware';
import { validate } from '@middleware/validate.middleware';
import { isSessionRevoked, revokeSessionNow } from '@common/utils/revocation';
import { isSessionIdle, touchSessionActivity } from '@common/utils/session-activity';
import { Session } from '@models/session.model';
import { introspectSchema } from './dto/introspection.dto';

export const introspectionRouter = Router();
// Either an application client secret or a tenant API key — both are legitimate callers here.
introspectionRouter.use(authenticateApplicationOrApiKey);

/**
 * POST /introspect — RFC7662-flavored: another product's backend sends a user's Nexus access
 * token in the body (its own Authorization header carries the API key, not the token being
 * checked — keeping "who is calling us" and "whose token is this" unambiguous) and gets back
 * whether it's live and what that user can do. Always 200; `active` carries the verdict, same as
 * a real introspection endpoint, so callers don't have to special-case HTTP error handling for
 * "the token was expired" vs. "the request itself was malformed".
 */
introspectionRouter.post('/', validate(introspectSchema), async (req, res) => {
  try {
    const claims = verifyAccessToken(req.body.token);

    // Mirror authenticate.middleware's checks exactly — an integrating product asking "is this
    // token live?" must get the same answer Nexus would give itself, including instant revocation.
    if (await isSessionRevoked(claims.sid)) {
      res.json({ active: false, reason: 'session_revoked' });
      return;
    }

    const livePermVersion = await redis.get(`perm_version:${claims.sub}`);
    if (livePermVersion !== null && Number(livePermVersion) !== claims.perm_version) {
      res.json({ active: false, reason: 'stale_permissions' });
      return;
    }

    // Idle timeout, enforced for integrated products. Without this the tenant's idle setting only
    // ever applied to Nexus's own frontend — see common/utils/session-activity.ts.
    const orgId = claims.org_id ? Number(claims.org_id) : null;
    if (await isSessionIdle(claims.sid, orgId)) {
      await revokeSessionNow(claims.sid);
      await Session.update({ isActive: false }, { where: { id: Number(claims.sid) } });
      res.json({ active: false, reason: 'idle_timeout' });
      return;
    }

    // This call IS the user being active in the integrating product. Count it, so their traffic
    // holds the session open exactly the way traffic against Nexus itself does.
    await touchSessionActivity(claims.sid);

    res.json({
      active: true,
      sub: claims.sub,
      email: claims.email,
      orgId: claims.org_id,
      roles: claims.roles,
      perms: claims.perms,
      exp: claims.exp,
    });
  } catch {
    res.json({ active: false, reason: 'invalid_or_expired' });
  }
});
