import assert from 'node:assert/strict';
import test from 'node:test';
import { configureBackgroundJobs, JOBS } from './backgroundJobs.js';

test('registers Mongo-backed jobs with singleton schedules and bounded concurrency', async () => {
  const definitions = new Map();
  const schedules = [];
  const immediateJobs = [];
  const agenda = {
    define: (name, handler, options) => definitions.set(name, { handler, options }),
    every: async (...args) => schedules.push(args),
    now: async (...args) => immediateJobs.push(args),
  };
  const handlers = {
    reconcileAdministrator: async () => {},
    runTelegramAlerts: async () => {},
    archiveBotAlerts: async () => {},
  };

  await configureBackgroundJobs(agenda, handlers, {
    administratorReconcileMs: 30_000,
  });

  assert.equal(definitions.has(JOBS.addressSync), false);
  assert.deepEqual(schedules, [
    [30_000, JOBS.administratorReconcile, undefined, { skipImmediate: true }],
    ['*/1 * * * *', JOBS.telegramAlerts, undefined, { skipImmediate: true }],
    ['10 hours', JOBS.botAlertArchive, undefined, { skipImmediate: true }],
  ]);
  assert.deepEqual(immediateJobs, [[JOBS.botAlertArchive]]);
  assert.equal(definitions.has(JOBS.botAlertArchive), true);
});
