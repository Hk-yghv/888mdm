import { setServers } from 'node:dns';

export function getMongoDnsServers(value = process.env.DNS_SERVERS) {
  return value?.split(',').map((server) => server.trim()).filter(Boolean) || [];
}

export function configureMongoDns() {
  const servers = getMongoDnsServers();
  if (servers.length) setServers(servers);
}
