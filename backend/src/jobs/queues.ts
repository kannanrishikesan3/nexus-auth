import { Queue } from 'bullmq';
import { createQueueConnection } from '@config/redis';

const connection = createQueueConnection();

export interface SendEmailJob {
  userId: number;
  to: string;
  template: string; // matches email_templates.type
  variables: Record<string, string>;
}

export interface SendSmsJob {
  userId: number;
  to: string;
  body: string;
}

export interface DispatchWebhookJob {
  organizationId: number;
  event: string;
  payload: Record<string, unknown>;
  /** When set, deliver only to this webhook (used by the "send test event" action) instead of fanning out to every subscriber. */
  onlyWebhookId?: number;
}

export const emailQueue = new Queue<SendEmailJob>('send-email', {
  connection,
  defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 5_000 } },
});
export const smsQueue = new Queue<SendSmsJob>('send-sms', {
  connection,
  defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 5_000 } },
});

/**
 * Webhooks get more attempts over a longer window than email/SMS: a tenant's endpoint being
 * briefly down (deploy, restart) is routine and shouldn't lose the event. 5 attempts with
 * exponential backoff from 10s spans roughly 10s → 20s → 40s → 80s ≈ 2.5 minutes of outage
 * tolerance. Failed jobs are retained so `GET /admin/webhooks/:id/deliveries` can explain them.
 */
export const webhookQueue = new Queue<DispatchWebhookJob>('dispatch-webhook', {
  connection,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 10_000 },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});
