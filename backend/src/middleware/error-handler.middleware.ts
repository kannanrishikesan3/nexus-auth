import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { AppError } from '@common/errors/AppError';

/** RFC7807-style error body. Must be registered last, after all routes. */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const traceId = randomUUID();

  if (err instanceof AppError) {
    res.status(err.status).json({
      type: err.type,
      title: err.title,
      status: err.status,
      detail: err.detail,
      traceId,
    });
    return;
  }

  // eslint-disable-next-line no-console
  console.error(`[unhandled:${traceId}]`, err);
  res.status(500).json({
    type: 'about:blank',
    title: 'Internal Server Error',
    status: 500,
    detail: 'An unexpected error occurred.',
    traceId,
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    type: 'about:blank',
    title: 'Not Found',
    status: 404,
    detail: `No route matches ${req.method} ${req.path}`,
    traceId: randomUUID(),
  });
}
