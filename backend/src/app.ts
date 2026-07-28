import 'express-async-errors';
import express, { Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from '@config/env';
import { swaggerSpec } from '@config/swagger';
import { apiRouter } from './api.router';
import { errorHandler, notFoundHandler } from '@middleware/error-handler.middleware';
import { getJwks } from '@common/utils/jwks';
import { healthRouter } from '@modules/health/health.routes';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header (curl, server-to-server) — always allow, browsers don't send this for
        // same-origin either so this never weakens browser-enforced CORS.
        if (!origin || env.allowedOrigins.includes(origin)) callback(null, true);
        else callback(new Error(`Origin ${origin} is not allowed by CORS.`));
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Liveness vs readiness — see modules/health. Mounted at the root, outside /api/v1, because a
  // load balancer probe should not depend on the API version prefix.
  app.use(healthRouter);
  app.get('/.well-known/jwks.json', (_req, res) => res.json(getJwks()));
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
