import { createApp } from './app';
import { env } from '@config/env';
import { sequelize } from '@models/index';
import { redis } from '@config/redis';

/**
 * Startup and shutdown.
 *
 * The shutdown half is what makes running more than one instance safe. Without it, a deploy or a
 * scale-down kills the process mid-request: a user gets a failed login for no reason, and worse, a
 * refresh can be interrupted between the database write and the response — leaving the client
 * without the rotated token it was issued, which our own reuse detection then reads as theft and
 * responds to by revoking the whole family.
 *
 * So: stop accepting new connections, let in-flight requests finish, then close the pools.
 */

const SHUTDOWN_GRACE_MS = 15_000;

async function main() {
  // Fail fast if the database is unreachable rather than starting and serving 500s — a container
  // that cannot reach its database should be restarted, not put into rotation.
  await sequelize.authenticate();

  const app = createApp();
  const server = app.listen(env.port, () => {
    // eslint-disable-next-line no-console
    console.log(`Nexus Identity API listening on :${env.port} (${env.nodeEnv})`);
  });

  let shuttingDown = false;

  async function shutdown(signal: string) {
    // A second Ctrl-C, or a SIGKILL chaser from the orchestrator, must not restart the sequence and
    // close pools out from under requests that are still finishing.
    if (shuttingDown) return;
    shuttingDown = true;

    // eslint-disable-next-line no-console
    console.log(`${signal} received — draining connections (up to ${SHUTDOWN_GRACE_MS / 1000}s)`);

    server.close(); // stops new connections; existing ones may complete

    const drained = new Promise<void>((resolve) => server.on('close', () => resolve()));
    const deadline = new Promise<void>((resolve) => setTimeout(resolve, SHUTDOWN_GRACE_MS));
    await Promise.race([drained, deadline]);

    // Closed after the HTTP server, never before: a pool closed underneath an in-flight request
    // turns a clean shutdown into failed requests.
    await Promise.allSettled([sequelize.close(), redis.quit()]);

    // eslint-disable-next-line no-console
    console.log('Shutdown complete.');
    process.exit(0);
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM')); // orchestrator stop / rolling deploy
  process.on('SIGINT', () => void shutdown('SIGINT')); // Ctrl-C in development
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start server:', err);
  process.exit(1);
});
