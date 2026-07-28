import { NextFunction, Request, Response } from 'express';
import { Op } from 'sequelize';
import { ApiKey } from '@models/api-key.model';
import { sha256Hex } from '@common/utils/tokens';
import { UnauthorizedError } from '@common/errors/AppError';

/** Applications are created with this client-id prefix — see applications.service. */
const APPLICATION_CLIENT_ID_PREFIX = 'app_';

export interface ApiKeyContext {
  apiKeyId: number;
  apiKeyName: string;
  organizationId: number;
  scopes: string[];
}

async function resolveApiKey(rawKey: string): Promise<ApiKeyContext | null> {
  const apiKey = await ApiKey.findOne({ where: { keyHash: sha256Hex(rawKey), revokedAt: { [Op.is]: null } } });
  if (!apiKey) return null;

  apiKey.update({ lastUsedAt: new Date() }).catch(() => {}); // best-effort, don't block the request on it

  return {
    apiKeyId: apiKey.id,
    apiKeyName: apiKey.name,
    organizationId: apiKey.organizationId,
    scopes: apiKey.scopes.split(',').map((s) => s.trim()),
  };
}

/**
 * Authenticates a server-to-server caller by API key (not a user). Deliberately separate from
 * `authenticate.middleware.ts` (which verifies end-user JWTs): a request here proves "this is a
 * legitimate integration for organization X", not "this is user Y" — those are different claims.
 * Used where the API key is the ONLY credential on the request (e.g. /introspect).
 */
export async function authenticateApiKey(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing API key.');

  const context = await resolveApiKey(header.slice('Bearer '.length));
  if (!context) throw new UnauthorizedError('Invalid or revoked API key.');

  req.apiKeyContext = context;
  next();
}

/**
 * Optional variant for endpoints that work with or without a caller identifying itself — e.g.
 * /auth/login is still usable by our own frontend (no key), but an integrating product that
 * *does* send its key gets its logins attributed to it in the audit trail / analytics. A key
 * that's present but wrong is still rejected — silently ignoring a bad key would let a typo'd
 * integration go unnoticed instead of failing loudly.
 */
export async function identifyClientApiKey(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const rawKey = req.headers['x-client-key'];
  if (!rawKey || typeof rawKey !== 'string') {
    next();
    return;
  }

  // An SDK-integrated product identifies itself by its APPLICATION CLIENT ID, which is the natural
  // thing for it to have on hand — it is public, unlike the secret. Accepting it here is what makes a
  // login attributable to "MediTrack" rather than just "some caller", which is the attribution the
  // audit trail and per-application analytics need.
  //
  // Grants NO authority whatsoever. A client ID is a public identifier, so this only ever labels the
  // request; every endpoint that actually authorises something still requires the secret (see
  // authenticate-application.middleware).
  if (rawKey.startsWith(APPLICATION_CLIENT_ID_PREFIX)) {
    const { Application } = await import('@models/application.model');
    const application = await Application.findOne({ where: { clientId: rawKey } });
    if (!application) throw new UnauthorizedError('Invalid client key.');
    if (!application.enabled) throw new UnauthorizedError('This application has been disabled.');

    req.applicationContext = {
      applicationId: application.id,
      applicationName: application.name,
      organizationId: application.organizationId,
    };
    next();
    return;
  }

  const context = await resolveApiKey(rawKey);
  if (!context) throw new UnauthorizedError('Invalid or revoked client key.');

  req.apiKeyContext = context;
  next();
}

declare global {
  namespace Express {
    interface Request {
      apiKeyContext?: ApiKeyContext;
    }
  }
}
