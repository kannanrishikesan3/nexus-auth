import { Worker } from 'bullmq';
import nodemailer from 'nodemailer';
import { createQueueConnection } from '@config/redis';
import { env } from '@config/env';
import { SendEmailJob } from './queues';
import { EmailTemplate } from '@models/email-template.model';
import { Notification } from '@models/notification.model';

const smtpTransport = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined,
    })
  : null;

function render(template: string, variables: Record<string, string>): string {
  return template.replace(/{{\s*(\w+)\s*}}/g, (_match, key) => variables[key] ?? '');
}

// Default bodies build real clickable links into the SPA rather than raw token strings —
// {{token}}/{{code}} are filled in by render() from the job's variables; the frontendUrl base
// is baked in here since it's the same for every email, not a per-job variable.
const DEFAULT_TEMPLATES: Record<string, { subject: string; body: string }> = {
  verify_email: {
    subject: 'Verify your email',
    body: `Hi {{name}}, verify your email address: ${env.frontendUrl}/verify-email/{{token}}`,
  },
  password_reset: {
    subject: 'Reset your password',
    body: `Hi {{name}}, reset your password: ${env.frontendUrl}/reset-password?token={{token}}`,
  },
  magic_link: {
    subject: 'Your login link',
    body: `Hi {{name}}, log in here: ${env.frontendUrl}/magic-link/{{token}}`,
  },
  otp_code: { subject: 'Your login code', body: 'Hi {{name}}, your code is {{code}}' },
  admin_invite: {
    subject: "You've been invited",
    body: `Hi {{name}}, set your password to finish joining: ${env.frontendUrl}/reset-password?token={{token}}`,
  },
  change_email: {
    subject: 'Confirm your new email address',
    body: `Hi {{name}}, confirm this address to finish changing your email: ${env.frontendUrl}/email-change/{{token}}`,
  },
  email_change_requested: {
    subject: 'Your email address is being changed',
    body: "Hi {{name}}, someone requested to change your account's email to {{newEmail}}. If this wasn't you, contact support immediately and change your password.",
  },
};

async function sendViaResend(to: string, subject: string, html: string): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.resend.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.resend.from, to, subject, html }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Resend responded ${response.status}: ${body}`);
  }
}

export function startSendEmailWorker() {
  const worker = new Worker<SendEmailJob>(
    'send-email',
    async (job) => {
      const notification = await Notification.findByPk(Number(job.id!.replace('email-', '')));
      try {
        const templateRow = await EmailTemplate.findOne({ where: { type: job.data.template, organizationId: null } });
        const fallback = DEFAULT_TEMPLATES[job.data.template] ?? { subject: job.data.template, body: '' };
        const subject = render(templateRow?.subject ?? fallback.subject, job.data.variables);
        const html = render(templateRow?.bodyHtml ?? fallback.body, job.data.variables);

        if (env.resend.apiKey) {
          await sendViaResend(job.data.to, subject, html);
        } else if (smtpTransport) {
          await smtpTransport.sendMail({ from: env.smtp.from, to: job.data.to, subject, html });
        } else {
          // Dev/no-provider-configured transport — makes the flow fully testable without real credentials.
          // eslint-disable-next-line no-console
          console.log(`[email:dev-transport] to=${job.data.to} subject="${subject}"\n${html}`);
        }

        await notification?.update({ status: 'sent' });
      } catch (err) {
        await notification?.update({ status: 'failed' });
        throw err;
      }
    },
    { connection: createQueueConnection() },
  );

  worker.on('failed', (job, err) => {
    // eslint-disable-next-line no-console
    console.error(`[send-email] job ${job?.id} failed:`, err.message);
  });

  return worker;
}
