import assert from 'node:assert/strict';
import test from 'node:test';
import { configureBackgroundJobs, JOBS } from './backgroundJobs.js';

test('registers Mongo-backed jobs with singleton schedules and bounded concurrency', async () => {
  const definitions = new Map();
  const schedules = [];
  const agenda = {
    define: (name, handler, options) => definitions.set(name, { handler, options }),
    every: async (...args) => schedules.push(args),
  };
  const handlers = {
    syncLocations: async () => {},
    reconcileAdministrator: async () => {},
    runTelegramAlerts: async () => {},
  };

  await configureBackgroundJobs(agenda, handlers, {
    addressSyncMs: 300_000,
    administratorReconcileMs: 30_000,
  });

  assert.equal(definitions.get(JOBS.addressSync).handler, handlers.syncLocations);
  assert.equal(definitions.get(JOBS.addressSync).options.concurrency, 1);
  assert.equal(definitions.get(JOBS.addressSync).options.lockLimit, 1);
  assert.deepEqual(schedules, [
    [300_000, JOBS.addressSync],
    [30_000, JOBS.administratorReconcile, undefined, { skipImmediate: true }],
    ['*/1 * * * *', JOBS.telegramAlerts, undefined, { skipImmediate: true }],
  ]);
});
