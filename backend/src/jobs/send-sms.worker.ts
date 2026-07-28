import { Worker } from 'bullmq';
import { createQueueConnection } from '@config/redis';
import { env } from '@config/env';
import { SendSmsJob } from './queues';
import { Notification } from '@models/notification.model';

export function startSendSmsWorker() {
  return new Worker<SendSmsJob>(
    'send-sms',
    async (job) => {
      const notification = await Notification.findByPk(Number(job.id!.replace('sms-', '')));
      try {
        if (env.sms.url && env.sms.apiKey) {
          const response = await fetch(env.sms.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.sms.apiKey}` },
            body: JSON.stringify({ to: job.data.to, body: job.data.body }),
          });
          if (!response.ok) throw new Error(`SMS provider responded ${response.status}`);
        } else {
          // Dev/no-provider-configured transport — see .env.example for SMS_PROVIDER_URL/API_KEY.
          // eslint-disable-next-line no-console
          console.log(`[sms:dev-transport] to=${job.data.to} body="${job.data.body}"`);
        }
        await notification?.update({ status: 'sent' });
      } catch (err) {
        await notification?.update({ status: 'failed' });
        throw err;
      }
    },
    { connection: createQueueConnection() },
  );
}
