export function getMongoEndpoint(uri) {
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/(?:[^@/]+@)?([^/?]+)/i);
  return match?.[1].toLowerCase() || '';
}

export function getMongoDatabaseName(uri) {
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/(?:[^@/]+@)?[^/]+\/([^/?]+)/i);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return '';
  }
}

export function getMongoIdentity(uri) {
  const endpoint = getMongoEndpoint(uri);
  const databaseName = getMongoDatabaseName(uri);
  return endpoint && databaseName ? `${endpoint}/${databaseName}` : '';
}
