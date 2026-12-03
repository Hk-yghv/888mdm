function readInteger(env, key, fallback, minimum, maximum = Number.MAX_SAFE_INTEGER) {
  const rawValue = env[key];
  if (rawValue === undefined || rawValue === '') return fallback;
  const value = Number(rawValue);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${key} must be an integer between ${minimum} and ${maximum}`);
  }
  return value;
}

export function getMongoConnectionOptions(env = process.env) {
  const maxPoolSize = readInteger(env, 'MONGO_MAX_POOL_SIZE', 30, 1, 1000);
  const minPoolSize = readInteger(env, 'MONGO_MIN_POOL_SIZE', Math.min(2, maxPoolSize), 0, maxPoolSize);
  const maxConnecting = readInteger(env, 'MONGO_MAX_CONNECTING', Math.min(4, maxPoolSize), 1, maxPoolSize);

  return {
    maxPoolSize,
    minPoolSize,
    maxConnecting,
    maxIdleTimeMS: readInteger(env, 'MONGO_MAX_IDLE_TIME_MS', 60_000, 0),
    waitQueueTimeoutMS: readInteger(env, 'MONGO_WAIT_QUEUE_TIMEOUT_MS', 5_000, 1),
    serverSelectionTimeoutMS: readInteger(env, 'MONGO_SERVER_SELECTION_TIMEOUT_MS', 10_000, 1),
  };
}

export function getMongooseAutoIndex(env = process.env) {
  const configured = env.MONGOOSE_AUTO_INDEX;
  if (configured === undefined || configured === '') return env.NODE_ENV !== 'production';
  if (configured === 'true') return true;
  if (configured === 'false') return false;
  throw new Error('MONGOOSE_AUTO_INDEX must be true or false');
}
