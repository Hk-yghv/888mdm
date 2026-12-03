import assert from 'node:assert/strict';
import test from 'node:test';
import { getMongoConnectionOptions, getMongooseAutoIndex } from './mongoOptions.js';

test('uses bounded MongoDB connection pool defaults', () => {
  assert.deepEqual(getMongoConnectionOptions({}), {
    maxPoolSize: 30,
    minPoolSize: 2,
    maxConnecting: 4,
    maxIdleTimeMS: 60_000,
    waitQueueTimeoutMS: 5_000,
    serverSelectionTimeoutMS: 10_000,
  });
});

test('accepts pool overrides when minimum and maximum values are consistent', () => {
  const options = getMongoConnectionOptions({
    MONGO_MAX_POOL_SIZE: '80',
    MONGO_MIN_POOL_SIZE: '8',
    MONGO_MAX_CONNECTING: '8',
    MONGO_WAIT_QUEUE_TIMEOUT_MS: '7000',
  });

  assert.equal(options.maxPoolSize, 80);
  assert.equal(options.minPoolSize, 8);
  assert.equal(options.maxConnecting, 8);
  assert.equal(options.waitQueueTimeoutMS, 7000);
});

test('adapts default pool values when the maximum pool is reduced', () => {
  const options = getMongoConnectionOptions({ MONGO_MAX_POOL_SIZE: '1' });

  assert.equal(options.maxPoolSize, 1);
  assert.equal(options.minPoolSize, 1);
  assert.equal(options.maxConnecting, 1);
});

test('rejects invalid pool configuration', () => {
  assert.throws(
    () => getMongoConnectionOptions({ MONGO_MAX_POOL_SIZE: '4', MONGO_MIN_POOL_SIZE: '5' }),
    /MONGO_MIN_POOL_SIZE must be an integer/,
  );
  assert.throws(
    () => getMongoConnectionOptions({ MONGO_MAX_CONNECTING: '0' }),
    /MONGO_MAX_CONNECTING must be an integer/,
  );
});

test('disables automatic index building in production by default', () => {
  assert.equal(getMongooseAutoIndex({ NODE_ENV: 'production' }), false);
  assert.equal(getMongooseAutoIndex({ NODE_ENV: 'development' }), true);
  assert.equal(getMongooseAutoIndex({ NODE_ENV: 'production', MONGOOSE_AUTO_INDEX: 'true' }), true);
  assert.throws(
    () => getMongooseAutoIndex({ MONGOOSE_AUTO_INDEX: 'yes' }),
    /MONGOOSE_AUTO_INDEX must be true or false/,
  );
});
