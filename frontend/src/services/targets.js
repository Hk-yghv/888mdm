import { apiRequest } from './apiClient';

export async function listTargets({ signal, includePeriods = false } = {}) {
  const endpoint = includePeriods ? '/targets?includePeriods=true' : '/targets';
  const payload = await apiRequest(endpoint, { signal });
  if (!Array.isArray(payload.targets)
    || !Array.isArray(payload.completedPeriods)
    || !payload.summary
    || typeof payload.summary !== 'object') {
    throw new Error('The server returned invalid Target data');
  }
  return payload;
}

export async function createTarget(values) {
  const payload = await apiRequest('/targets', {
    method: 'POST',
    body: JSON.stringify(values),
  });
  if (!payload.target || typeof payload.target !== 'object') {
    throw new Error('The server returned an invalid Target');
  }
  return payload.target;
}

export async function updateTarget(id, values) {
  const payload = await apiRequest(`/targets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(values),
  });
  if (!payload.target || typeof payload.target !== 'object') {
    throw new Error('The server returned an invalid updated Target');
  }
  return payload.target;
}

export async function deleteTarget(id) {
  const payload = await apiRequest(`/targets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (payload.success !== true) {
    throw new Error('The server did not confirm Target deletion');
  }
  return true;
}

export async function endTarget(id, expiredDate) {
  const payload = await apiRequest(`/targets/${encodeURIComponent(id)}/end`, {
    method: 'PATCH',
    body: JSON.stringify({ expiredDate }),
  });
  if (!payload.target || typeof payload.target !== 'object') {
    throw new Error('The server returned an invalid ended Target');
  }
  return payload.target;
}
