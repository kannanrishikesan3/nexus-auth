import { Worker } from 'bullmq';
import crypto from 'crypto';
import { Op } from 'sequelize';
import { createQueueConnection } from '@config/redis';
import { DispatchWebhookJob } from './queues';
import { Webhook } from '@models/webhook.model';
import { WebhookDelivery } from '@models/webhook-delivery.model';
import { decrypt } from '@common/utils/encryption';

const DELIVERY_TIMEOUT_MS = 10_000;

function sign(secret: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

/**
 * Delivers to one webhook and records the attempt. Throws on failure so BullMQ retries per the
 * job's backoff — every attempt, including the failed ones, leaves a webhook_deliveries row so a
 * tenant can see what happened rather than guessing why their endpoint never fired.
 */
async function deliver(webhook: Webhook, event: string, body: string, attempt: number): Promise<void> {
  const secret = decrypt(webhook.secretEnc.toString());
  const startedAt = Date.now();

  let statusCode: number | null = null;
  let error: string | null = null;

  try {
    const response = await fetch(webhook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Nexus-Signature': sign(secret, body),
        'X-Nexus-Event': event,
        'X-Nexus-Delivery-Attempt': String(attempt),
      },
      body,
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
    });
    statusCode = response.status;
    if (!response.ok) error = `Endpoint responded ${response.status}`;
  } catch (err) {
    // Network failure / DNS / timeout — no status code to record.
    error = err instanceof Error ? err.message.slice(0, 500) : 'Unknown delivery error';
  }

  await WebhookDelivery.create({
    webhookId: webhook.id,
    event,
    attempt,
    success: error === null,
    statusCode,
    error,
    durationMs: Date.now() - startedAt,
    payload: JSON.parse(body),
  }).catch((logErr) => console.error('dispatch-webhook - failed to record delivery:', logErr));

  if (error) throw new Error(`Webhook ${webhook.id}: ${error}`);
}

export function startDispatchWebhookWorker() {
  const worker = new Worker<DispatchWebhookJob>(
    'dispatch-webhook',
    async (job) => {
      const { organizationId, event, payload, onlyWebhookId } = job.data;
      const attempt = job.attemptsMade + 1;

      // events is a JSON array column (e.g. ["user.created","login.success"]); matching the
      // quoted event name as a substring of the serialized array is a pragmatic stand-in for a
      // real JSON_CONTAINS() query and is exact enough given event names never collide as substrings.
      const webhooks = await Webhook.findAll({
        where: {
          organizationId,
          enabled: true,
          ...(onlyWebhookId ? { id: onlyWebhookId } : { events: { [Op.substring]: `"${event}"` } }),
        },
      });
      if (webhooks.length === 0) return;

      const body = JSON.stringify({ event, payload, sentAt: new Date().toISOString() });

      // Deliver to every subscriber, but don't let one broken endpoint stop the others. If any
      // failed, rethrow so the job retries — already-succeeded endpoints will get a duplicate on
      // retry, which is why the payload carries an event identity for consumers to dedupe on.
      const results = await Promise.allSettled(webhooks.map((w) => deliver(w, event, body, attempt)));
      const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (failures.length > 0) {
        throw new Error(failures.map((f) => String(f.reason?.message ?? f.reason)).join('; '));
      }
    },
    { connection: createQueueConnection() },
  );

  worker.on('failed', (job, err) => {
    const attempts = job?.opts?.attempts ?? 1;
    const made = job?.attemptsMade ?? 0;
    const exhausted = made >= attempts;
    console.error(
      `[dispatch-webhook] ${exhausted ? 'GAVE UP' : 'retrying'} (attempt ${made}/${attempts}) for event ${job?.data?.event}:`,
      err.message,
    );
  });

  return worker;
}
