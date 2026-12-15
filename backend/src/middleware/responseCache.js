function createTtlCache({
  ttlMs = 30_000,
  maxEntries = 512,
  maxBytes = 24 * 1024 * 1024,
  maxEntryBytes = 1024 * 1024,
  now = Date.now,
} = {}) {
  const entries = new Map();
  let currentBytes = 0;

  const remove = (key) => {
    const entry = entries.get(key);
    if (!entry) return;
    currentBytes -= entry.size;
    entries.delete(key);
  };

  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        remove(key);
        return undefined;
      }
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value, entryTtlMs = ttlMs) {
      if (entryTtlMs <= 0) return;
      const serialized = JSON.stringify(value);
      if (serialized === undefined) return;
      const size = Buffer.byteLength(serialized);
      if (size > maxEntryBytes || size > maxBytes) return;
      remove(key);
      while (entries.size >= maxEntries || currentBytes + size > maxBytes) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey === undefined) break;
        remove(oldestKey);
      }
      entries.set(key, { value, size, expiresAt: now() + entryTtlMs });
      currentBytes += size;
    },
    clear() {
      entries.clear();
      currentBytes = 0;
    },
    get size() {
      return entries.size;
    },
  };
}

const cache = createTtlCache();
let cacheGeneration = 0;
const REFERENCE_LIST_PATHS = new Set([
  '/api/brands',
  '/api/calculate-schedules',
  '/api/locations',
  '/api/lost-modes/bot-settings',
  '/api/lost-modes/bots',
  '/api/lost-modes/settings',
  '/api/names',
  '/api/product-settings',
  '/api/roles',
  '/api/subbrands',
  '/api/team-dayoffs',
  '/api/team-members',
  '/api/team-organizations',
]);

function getCacheTtl(req) {
  const pathname = new URL(req.originalUrl, 'http://localhost').pathname;
  if (pathname === '/api/accounts') return 5_000;
  if (pathname === '/api/contracts' && req.query.paginate === 'true') return 5_000;
  if (
    pathname === '/api/lost-modes/devices'
    && req.query.paginate === 'true'
    && req.query.tab === 'action'
  ) return 5_000;
  return REFERENCE_LIST_PATHS.has(pathname) ? 30_000 : 0;
}

function getCacheKey(req) {
  const query = Object.entries(req.query)
    .sort(([left], [right]) => left.localeCompare(right));
  return JSON.stringify({
    accountId: String(req.account?._id || ''),
    brandId: String(req.brandId || ''),
    isSuperAdmin: Boolean(req.isSuperAdmin),
    allSubBrands: Boolean(req.allSubBrands),
    availableSubBrandIds: (req.availableSubBrandIds || []).map(String).sort(),
    permissions: req.account?.permissions || {},
    path: new URL(req.originalUrl, 'http://localhost').pathname,
    query,
    subBrandId: String(req.subBrandId || ''),
  });
}

export function responseCache(req, res, next) {
  if (req.method !== 'GET') {
    if (!['HEAD', 'OPTIONS'].includes(req.method)) {
      res.once('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          cacheGeneration += 1;
          cache.clear();
        }
      });
    }
    return next();
  }
  const bypassCache = req.get('cache-control')?.toLowerCase().includes('no-cache');
  const ttlMs = getCacheTtl(req);
  if (!ttlMs) return next();
  const key = getCacheKey(req);
  const requestGeneration = cacheGeneration;
  const cached = bypassCache ? undefined : cache.get(key);
  if (cached) {
    res.setHeader('X-Response-Cache', 'HIT');
    return res.status(cached.status).type('application/json').send(cached.body);
  }

  const sendJson = res.json.bind(res);
  res.json = (value) => {
    if (cacheGeneration === requestGeneration && res.statusCode >= 200 && res.statusCode < 300) {
      cache.set(key, {
        status: res.statusCode,
        body: JSON.stringify(value),
      }, ttlMs);
    }
    res.setHeader('X-Response-Cache', 'MISS');
    return sendJson(value);
  };
  return next();
}

export { createTtlCache };
