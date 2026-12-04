import { apiRequest } from './apiClient';

let locationsPromise;

export async function getLocations() {
  if (!locationsPromise) {
    locationsPromise = apiRequest('/locations')
      .then((payload) => {
        if (!Array.isArray(payload.locations)) {
          throw new Error('The server did not return a valid address list');
        }
        return payload.locations;
      });
  }

  const request = locationsPromise;
  try {
    return await request;
  } finally {
    if (locationsPromise === request) locationsPromise = null;
  }
}

export async function startLocationSync() {
  return apiRequest('/locations/sync', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function getLocationSyncStatus() {
  return apiRequest('/locations/sync/status', {
    headers: { 'Cache-Control': 'no-cache' },
  });
}
