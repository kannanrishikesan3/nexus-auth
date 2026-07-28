import { NextFunction, Request, Response } from 'express';
import { redis } from '@config/redis';
import { TooManyRequestsError } from '@common/errors/AppError';

interface RateLimitOptions {
  keyPrefix: string;
  limit: number;
  windowSeconds: number;
  /** Derives the bucket key from the request, e.g. IP, email, or IP+email combined. */
  keyFn: (req: Request) => string;
}

/** Fixed-window counter in Redis — simple, and sufficient for auth-endpoint abuse mitigation. */
export function rateLimiter(options: RateLimitOptions) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const key = `ratelimit:${options.keyPrefix}:${options.keyFn(req)}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, options.windowSeconds);
    if (count > options.limit) throw new TooManyRequestsError();
    next();
  };
}

export const loginRateLimiterByIp = rateLimiter({
  keyPrefix: 'login-ip',
  limit: 10,
  windowSeconds: 60,
  keyFn: (req) => req.ip ?? 'unknown',
});

export const loginRateLimiterByEmail = rateLimiter({
  keyPrefix: 'login-email',
  limit: 5,
  windowSeconds: 60,
  keyFn: (req) => String(req.body?.email ?? 'unknown').toLowerCase(),
});

export const otpRateLimiter = rateLimiter({
  keyPrefix: 'otp',
  limit: 1,
  windowSeconds: 30,
  keyFn: (req) => String(req.body?.email ?? req.body?.phone ?? 'unknown').toLowerCase(),
});
