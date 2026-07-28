import { Router } from 'express';
import { sequelize } from '@models/index';
import { redis } from '@config/redis';
import { publishedKeys } from '@config/signing-keys';

/**
 * Liveness and readiness, kept apart on purpose.
 *
 * The old /health returned `{status:"ok"}` unconditionally, which is worse than having no health
 * check: a load balancer would keep routing logins to an instance whose database had gone away,
 * because the endpoint cheerfully said it was fine. A health check that cannot fail is decoration.
 *
 *   /health  — liveness.  "This process is running." Used by an orchestrator to decide whether to
 *              RESTART. Must not touch dependencies: if MySQL is down, restarting the app does not
 *              help, and a restart loop while the database recovers turns a partial outage into a
 *              total one.
 *
 *   /ready   — readiness. "This instance can serve a login right now." Used by a load balancer to
 *              decide whether to SEND TRAFFIC. Checks the dependencies a login actually needs, so a
 *              broken instance is taken out of rotation rather than failing requests.
 */
export const healthRouter = Router();

/** How long a dependency check may take before we call it unhealthy. */
const PROBE_TIMEOUT_MS = 2_000;

async function withTimeout<T>(label: string, work: Promise<T>): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await Promise.race([
      work,
      new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out`)), PROBE_TIMEOUT_MS)),
    ]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
});

healthRouter.get('/ready', async (_req, res) => {
  const [database, cache] = await Promise.all([
    withTimeout('database', sequelize.authenticate()),
    withTimeout('redis', redis.ping()),
  ]);

  // A signing key that failed to load means every token we issue would be unverifiable. Cheap to
  // check, and catches a bad secret mount before any user meets it.
  const signingKeyLoaded = publishedKeys().length > 0;

  const ready = database.ok && cache.ok && signingKeyLoaded;

  // 503, not a 200 with a false flag — load balancers route on status codes, and a body nobody
  // parses is how a dead instance stays in rotation.
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    checks: {
      database: database.ok ? 'ok' : `failed: ${database.error}`,
      redis: cache.ok ? 'ok' : `failed: ${cache.error}`,
      signingKey: signingKeyLoaded ? 'ok' : 'failed: no signing key loaded',
    },
  });
});
