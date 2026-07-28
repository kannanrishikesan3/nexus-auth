import { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '@config/jwt';
import { redis } from '@config/redis';
import { UnauthorizedError } from '@common/errors/AppError';
import { isSessionRevoked } from '@common/utils/revocation';
import { touchSessionActivity } from '@common/utils/session-activity';

/**
 * Verifies the access JWT and populates req.user. Also guards against the window between
 * a role/permission change and the JWT's natural 15-minute expiry: perm_version embedded in
 * the token is compared against the live Redis value (falls back to the DB-cached version on
 * a Redis miss) written whenever a user's roles/permissions/direct-grants change.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing bearer token.');

  const token = header.slice('Bearer '.length);
  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch {
    throw new UnauthorizedError('Access token is invalid or expired.');
  }

  // Instant revocation: a signed token would otherwise stay valid until its exp even after
  // logout/suspend/session-revoke. See common/utils/revocation.ts.
  if (await isSessionRevoked(claims.sid)) {
    throw new UnauthorizedError('This session has been revoked. Please log in again.');
  }

  const livePermVersion = await redis.get(`perm_version:${claims.sub}`);
  if (livePermVersion !== null && Number(livePermVersion) !== claims.perm_version) {
    throw new UnauthorizedError('Permissions have changed. Please refresh your session.');
  }

  // Using Nexus counts as activity on the session, on the same footing as an integrated product's
  // /introspect calls — otherwise the idle timeout would measure "time since last token refresh".
  void touchSessionActivity(claims.sid);

  req.claims = claims;
  req.user = {
    id: Number(claims.sub),
    orgId: claims.org_id ? Number(claims.org_id) : null,
    roles: claims.roles,
    perms: claims.perms,
    permVersion: claims.perm_version,
    sessionId: Number(claims.sid),
  };
  next();
}
