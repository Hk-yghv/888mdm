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
