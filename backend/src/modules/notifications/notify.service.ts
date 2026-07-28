import { Notification } from '@models/notification.model';
import { emailQueue, smsQueue } from '@jobs/queues';

/** Writes the notifications row (status=queued) and enqueues the actual send as a background job. */
export async function queueEmail(userId: number, to: string, template: string, variables: Record<string, string>) {
  const notification = await Notification.create({
    userId,
    channel: 'email',
    type: template,
    payload: { to, variables },
  });
  await emailQueue.add('send-email', { userId, to, template, variables }, { jobId: `email-${notification.id}` });
  return notification;
}

export async function queueSms(userId: number, to: string, body: string) {
  const notification = await Notification.create({ userId, channel: 'sms', type: 'sms', payload: { to, body } });
  await smsQueue.add('send-sms', { userId, to, body }, { jobId: `sms-${notification.id}` });
  return notification;
}
