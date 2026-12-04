const BATCH_SIZE = 250;

function normalizeValue(value) {
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, normalizeValue(value[key])]),
    );
  }
  return value;
}

function sameLocationData(source, stored) {
  const { _id, syncedAt, ...storedData } = stored;
  return JSON.stringify(normalizeValue(source)) === JSON.stringify(normalizeValue(storedData));
}

function yieldToEventLoop() {
  return new Promise((resolve) => setImmediate(resolve));
}

export function createAddressSync({ readLocations, addressConnection, now = () => new Date() }) {
  let state = {
    running: false,
    phase: 'idle',
    progress: 0,
    scanned: 0,
    total: 0,
    added: 0,
    updated: 0,
    unchanged: 0,
    error: '',
    finishedAt: null,
  };

  const getStatus = () => ({ ...state });

  const run = async () => {
    try {
      state = { ...state, phase: 'fetching', progress: 5 };
      const sourceLocations = await readLocations();
      state = { ...state, phase: 'comparing', progress: 15, total: sourceLocations.length };

      const locationCollection = addressConnection.collection('locations');
      const existingLocations = sourceLocations.length
        ? await locationCollection.find({
          _id: { $in: sourceLocations.map(({ id }) => id) },
        }).toArray()
        : [];
      const existingById = new Map(existingLocations.map((location) => [String(location._id), location]));
      const changes = [];

      for (let offset = 0; offset < sourceLocations.length; offset += BATCH_SIZE) {
        const batch = sourceLocations.slice(offset, offset + BATCH_SIZE);
        for (const location of batch) {
          if (!location || typeof location.id !== 'string' || !location.id.trim()
            || !location.data || typeof location.data !== 'object' || Array.isArray(location.data)) {
            throw new Error('Firebase returned a location without a valid ID or data object');
          }
          const current = existingById.get(location.id);
          const isChanged = !current || !sameLocationData(location.data, current);
          if (!current) state = { ...state, added: state.added + 1 };
          else if (isChanged) {
            state = { ...state, updated: state.updated + 1 };
          } else {
            state = { ...state, unchanged: state.unchanged + 1 };
          }
          if (isChanged) {
            changes.push({
              replaceOne: {
                filter: { _id: location.id },
                replacement: { ...location.data, _id: location.id, syncedAt: now() },
                upsert: true,
              },
            });
          }
        }
        const scanned = Math.min(offset + batch.length, sourceLocations.length);
        state = {
          ...state,
          scanned,
          progress: sourceLocations.length
            ? 15 + Math.round((scanned / sourceLocations.length) * 35)
            : 50,
        };
        await yieldToEventLoop();
      }

      state = { ...state, phase: 'syncing', progress: changes.length ? 50 : 100 };
      for (let offset = 0; offset < changes.length; offset += BATCH_SIZE) {
        const batch = changes.slice(offset, offset + BATCH_SIZE);
        await locationCollection.bulkWrite(batch, { ordered: false });
        const completed = Math.min(offset + batch.length, changes.length);
        state = {
          ...state,
          progress: 50 + Math.round((completed / changes.length) * 50),
        };
        await yieldToEventLoop();
      }

      state = {
        ...state,
        running: false,
        phase: 'complete',
        progress: 100,
        finishedAt: now(),
      };
    } catch (error) {
      console.error('Manual address sync from Firebase failed:', error);
      state = {
        ...state,
        running: false,
        phase: 'error',
        error: error.message || 'Address sync failed',
        finishedAt: now(),
      };
    }
  };

  const start = () => {
    if (state.running) return false;
    state = {
      running: true,
      phase: 'starting',
      progress: 0,
      scanned: 0,
      total: 0,
      added: 0,
      updated: 0,
      unchanged: 0,
      error: '',
      finishedAt: null,
    };
    void run();
    return true;
  };

  return { getStatus, start };
}
