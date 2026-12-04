import assert from 'node:assert/strict';
import test from 'node:test';
import { createAddressSync } from './addressSync.js';

function createAddressConnection(initialLocations = []) {
  const locations = new Map(initialLocations.map((location) => [location._id, location]));
  const writes = [];
  return {
    locations,
    writes,
    collection(name) {
      assert.equal(name, 'locations');
      return {
        find: ({ _id }) => ({
          toArray: async () => [...locations.values()].filter((location) => _id.$in.includes(location._id)),
        }),
        bulkWrite: async (operations) => {
          writes.push(...operations);
          operations.forEach(({ replaceOne }) => {
            locations.set(replaceOne.filter._id, replaceOne.replacement);
          });
        },
      };
    },
  };
}

async function waitForCompletion(sync) {
  for (let attempt = 0; attempt < 100 && sync.getStatus().running; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return sync.getStatus();
}

test('syncs only new or changed Firebase locations and reports progress', async () => {
  const addressConnection = createAddressConnection([
    { _id: 'same', name: 'Same', province: 'One', syncedAt: new Date('2026-01-01') },
    { _id: 'changed', name: 'Old', province: 'One', syncedAt: new Date('2026-01-01') },
  ]);
  const sync = createAddressSync({
    addressConnection,
    readLocations: async () => [
      { id: 'same', data: { name: 'Same', province: 'One' } },
      { id: 'changed', data: { name: 'Changed', province: 'Two' } },
      { id: 'new', data: { name: 'New', province: 'Three' } },
    ],
    now: () => new Date('2026-12-04T00:00:00.000Z'),
  });

  assert.equal(sync.start(), true);
  const status = await waitForCompletion(sync);

  assert.equal(status.phase, 'complete');
  assert.equal(status.progress, 100);
  assert.equal(status.scanned, 3);
  assert.equal(status.added, 1);
  assert.equal(status.updated, 1);
  assert.equal(status.unchanged, 1);
  assert.equal(addressConnection.writes.length, 2);
  assert.equal(addressConnection.locations.get('changed').name, 'Changed');
  assert.equal(addressConnection.locations.has('same'), true);
});

test('reports no changes without rewriting existing locations', async () => {
  const addressConnection = createAddressConnection([
    { _id: 'same', name: 'Same', province: 'One', syncedAt: new Date('2026-01-01') },
  ]);
  const sync = createAddressSync({
    addressConnection,
    readLocations: async () => [{ id: 'same', data: { name: 'Same', province: 'One' } }],
  });

  sync.start();
  const status = await waitForCompletion(sync);

  assert.equal(status.phase, 'complete');
  assert.equal(status.added, 0);
  assert.equal(status.updated, 0);
  assert.equal(status.unchanged, 1);
  assert.equal(addressConnection.writes.length, 0);
});

test('does not start an overlapping address sync', async () => {
  let releaseRead;
  const sync = createAddressSync({
    addressConnection: createAddressConnection(),
    readLocations: () => new Promise((resolve) => { releaseRead = resolve; }),
  });

  assert.equal(sync.start(), true);
  assert.equal(sync.start(), false);
  releaseRead([]);
  assert.equal((await waitForCompletion(sync)).phase, 'complete');
});
