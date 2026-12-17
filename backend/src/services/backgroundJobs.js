import { Agenda, exponential } from 'agenda';
import { MongoBackend } from '@agendajs/mongo-backend';

const JOB_LOCK_LIFETIME_MS = 30 * 60 * 1000;
const RETRY_POLICY = exponential({ delay: 5_000, maxRetries: 3 });
const JOBS = {
  addressSync: 'sync-address-locations',
  administratorReconcile: 'reconcile-protected-administrator',
  telegramAlerts: 'run-scheduled-telegram-alerts',
  botAlertArchive: 'archive-sent-bot-alerts-to-google-sheets',
};

export async function configureBackgroundJobs(agenda, handlers, intervals) {
  const definitionOptions = {
    concurrency: 1,
    lockLimit: 1,
    lockLifetime: JOB_LOCK_LIFETIME_MS,
    backoff: RETRY_POLICY,
  };
  agenda.define(JOBS.administratorReconcile, handlers.reconcileAdministrator, definitionOptions);
  agenda.define(
    JOBS.telegramAlerts,
    async () => handlers.runTelegramAlerts(),
    definitionOptions,
  );
  agenda.define(
    JOBS.botAlertArchive,
    async () => handlers.archiveBotAlerts(),
    definitionOptions,
  );

  await Promise.all([
    agenda.every(intervals.administratorReconcileMs, JOBS.administratorReconcile, undefined, {
      skipImmediate: true,
    }),
    agenda.every('*/1 * * * *', JOBS.telegramAlerts, undefined, { skipImmediate: true }),
    agenda.every('10 hours', JOBS.botAlertArchive, undefined, { skipImmediate: true }),
  ]);
  await agenda.now(JOBS.botAlertArchive);
}

export async function startBackgroundJobs({
  mongoDb,
  reconcileAdministrator,
  runTelegramAlerts,
  archiveBotAlerts,
  administratorReconcileMs,
}) {
  const agenda = new Agenda({
    backend: new MongoBackend({ mongo: mongoDb, collection: 'backgroundJobs' }),
    name: `system-mdm-${process.pid}`,
    processEvery: '5 seconds',
    maxConcurrency: 3,
    defaultConcurrency: 1,
    defaultLockLifetime: JOB_LOCK_LIFETIME_MS,
  });
  agenda.on('fail', (error, job) => {
  console.error(
    `Background job ${job?.attrs?.name || 'unknown'} failed:`,
    error.stack || error
  );
});
  agenda.on('error', (error) => {
    console.error('Background job scheduler error:', error.message);
  });

  await agenda.cancel({ name: JOBS.addressSync });
  await agenda.start();
  try {
    await configureBackgroundJobs(agenda, {
      reconcileAdministrator,
      runTelegramAlerts,
      archiveBotAlerts,
    }, {
      administratorReconcileMs,
    });
  } catch (error) {
    await agenda.stop();
    throw error;
  }
  return agenda;
}

export { JOBS };
