import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { BadRequestError } from '@common/errors/AppError';

type Segment = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, segment: Segment = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[segment]);
    if (!result.success) {
      const detail = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new BadRequestError(detail);
    }
    req[segment] = result.data;
    next();
  };
}
