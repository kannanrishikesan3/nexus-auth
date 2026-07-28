import { AccessTokenClaims } from '@config/jwt';

export interface AuthenticatedUser {
  id: number;
  orgId: number | null;
  roles: string[];
  perms: string[];
  permVersion: number;
  sessionId: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      claims?: AccessTokenClaims;
    }
  }
}

export {};
