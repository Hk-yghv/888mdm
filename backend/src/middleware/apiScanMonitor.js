import { recordApiScanIncident } from '../services/securityMonitor.js';

export async function apiScanMonitor(req, res, next) {
  try {
    await recordApiScanIncident({
      ip: (req.ip || req.socket?.remoteAddress || '').toLowerCase(),
      path: `${req.baseUrl}${req.path}`.slice(0, 300),
      method: req.method,
    });
    return res.status(404).json({ message: 'API route not found' });
  } catch (error) {
    return next(error);
  }
}
