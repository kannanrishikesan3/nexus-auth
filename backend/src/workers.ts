import { sequelize } from '@models/index';
import { startSendEmailWorker } from '@jobs/send-email.worker';
import { startSendSmsWorker } from '@jobs/send-sms.worker';
import { startDispatchWebhookWorker } from '@jobs/dispatch-webhook.worker';

/** Separate process from the API server — run with `npm run worker`. */
async function main() {
  await sequelize.authenticate();
  startSendEmailWorker();
  startSendSmsWorker();
  startDispatchWebhookWorker();
  // eslint-disable-next-line no-console
  console.log('Nexus Identity background workers started (email, sms, webhook).');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start workers:', err);
  process.exit(1);
});
