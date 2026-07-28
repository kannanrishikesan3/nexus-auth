import { NextFunction, Request, Response } from 'express';
import { Op } from 'sequelize';
import { Application } from '@models/application.model';
import { sha256Hex } from '@common/utils/tokens';
import { UnauthorizedError } from '@common/errors/AppError';

export interface ApplicationContext {
  applicationId: number;
  applicationName: string;
  organizationId: number;
  /** True when the caller authenticated with a secret that is mid-rotation. */
  usingRetiringSecret?: boolean;
}

/**
 * Resolves a presented client secret to an application, accepting either the current secret or one
 * still inside its rotation grace window (see applications.service.rotateSecret).
 *
 * The grace lookup is bounded by previous_secret_expires_at in the query itself rather than checked
 * afterwards, so an expired grace secret can never match even if the cleanup never ran.
 */
async function resolveApplication(secret: string): Promise<{ application: Application; retiring: boolean } | null> {
  const hash = sha256Hex(secret);

  const current = await Application.findOne({ where: { clientSecretHash: hash } });
  if (current) return { application: current, retiring: false };

  const retiring = await Application.findOne({
    where: {
      previousClientSecretHash: hash,
      previousSecretExpiresAt: { [Op.gt]: new Date() },
    },
  });
  return retiring ? { application: retiring, retiring: true } : null;
}

/**
 * Authenticates an *application* — a tenant's product (e.g. Rishi's "TrustCenter") calling Nexus
 * server-to-server on behalf of its own end users. This is the credential that establishes
 * "requests on this connection belong to organization X's application Y", which is what lets
 * /provision put end users into the right tenant instead of inventing a tenant per user.
 *
 * Distinct from authenticate-api-key (a tenant admin's personal integration key) and from
 * authenticate (an end user's own JWT).
 */
export async function authenticateApplication(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing application credentials.');

  const resolved = await resolveApplication(header.slice('Bearer '.length));
  if (!resolved) throw new UnauthorizedError('Invalid application credentials.');
  if (!resolved.application.enabled) throw new UnauthorizedError('This application has been disabled.');

  req.applicationContext = {
    applicationId: resolved.application.id,
    applicationName: resolved.application.name,
    organizationId: resolved.application.organizationId,
    usingRetiringSecret: resolved.retiring,
  };

  if (resolved.retiring) {
    // Surfaced so a tenant can tell whether a rotation has actually landed everywhere before the
    // window closes — otherwise the grace period just delays the same silent breakage.
    // eslint-disable-next-line no-console
    console.warn(
      `[application-auth] "${resolved.application.name}" authenticated with its retiring secret ` +
        `(valid until ${resolved.application.previousSecretExpiresAt?.toISOString()}). Deploy the new secret.`,
    );
  }

  next();
}

/**
 * Accepts EITHER an application client secret (nxa_…) or a tenant API key (nk_live_…). Endpoints
 * that serve both kinds of server-to-server caller need this: /introspect, for instance, is used
 * by an integrating product (application credential) *and* by a tenant's own scripts (API key),
 * and requiring only one silently breaks the other — which is exactly how TrustCenter's
 * introspection calls ended up failing open to local-only verification.
 */
export async function authenticateApplicationOrApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing credentials.');

  const resolved = await resolveApplication(header.slice('Bearer '.length));

  if (resolved) {
    if (!resolved.application.enabled) throw new UnauthorizedError('This application has been disabled.');
    req.applicationContext = {
      applicationId: resolved.application.id,
      applicationName: resolved.application.name,
      organizationId: resolved.application.organizationId,
      usingRetiringSecret: resolved.retiring,
    };
    next();
    return;
  }

  // Not an application secret — fall through to the API-key path, which throws if that fails too.
  const { authenticateApiKey } = await import('./authenticate-api-key.middleware');
  return authenticateApiKey(req, res, next);
}

declare global {
  namespace Express {
    interface Request {
      applicationContext?: ApplicationContext;
    }
  }
}
