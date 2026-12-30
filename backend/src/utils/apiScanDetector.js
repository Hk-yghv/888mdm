export function createApiScanDetector({
  threshold = 10,
  windowMs = 60 * 1000,
  maxSamples = 5,
} = {}) {
  const attemptsByIp = new Map();
  let lastCleanupAt = Number.NEGATIVE_INFINITY;

  return function recordMissingApiPath({ ip, path, method, now = Date.now() }) {
    if (!ip) return null;

    if (now - lastCleanupAt >= windowMs) {
      for (const [trackedIp, record] of attemptsByIp) {
        if (now - record.windowStartedAt >= windowMs) attemptsByIp.delete(trackedIp);
      }
      lastCleanupAt = now;
    }

    let record = attemptsByIp.get(ip);
    if (!record || now - record.windowStartedAt >= windowMs) {
      record = {
        windowStartedAt: now,
        count: 0,
        paths: [],
        alerted: false,
      };
    }

    record.count += 1;
    const safePath = String(path || '').slice(0, 300);
    if (safePath && record.paths.length < maxSamples && !record.paths.includes(safePath)) {
      record.paths.push(safePath);
    }
    attemptsByIp.set(ip, record);
    if (attemptsByIp.size > 10000) {
      const oldestIp = attemptsByIp.keys().next().value;
      if (oldestIp) attemptsByIp.delete(oldestIp);
    }

    if (record.alerted || record.count < threshold) return null;
    record.alerted = true;
    return {
      ip,
      count: record.count,
      method: String(method || '').slice(0, 10),
      apiPaths: [...record.paths],
      windowStartedAt: new Date(record.windowStartedAt),
    };
  };
}
