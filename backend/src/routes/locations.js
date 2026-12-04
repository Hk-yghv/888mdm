import { Router } from 'express';

const router = Router();

function requireSuperAdmin(req, res) {
  if (req.isSuperAdmin) return true;
  res.status(403).json({ message: 'Only the SuperAdmin can synchronize address locations' });
  return false;
}

router.post('/sync', (req, res) => {
  if (!requireSuperAdmin(req, res)) return;
  const addressSync = req.app.locals.addressSync;
  if (!addressSync) {
    return res.status(503).json({ message: 'Address synchronization is not available' });
  }
  const started = addressSync.start();
  return res.status(started ? 202 : 200).json({ started, ...addressSync.getStatus() });
});

router.get('/sync/status', (req, res) => {
  if (!requireSuperAdmin(req, res)) return;
  const addressSync = req.app.locals.addressSync;
  if (!addressSync) {
    return res.status(503).json({ message: 'Address synchronization is not available' });
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.json(addressSync.getStatus());
});

router.get('/', async (req, res, next) => {
  try {
    const connection = req.app.locals.addressConnection;
    if (!connection) {
      return res.status(503).json({ message: 'Address database is not available' });
    }

    const locations = await connection.collection('locations')
      .find({})
      .sort({ name: 1 })
      .toArray();
    return res.json({
      locations: locations.map(({ _id, syncedAt, ...location }) => ({
        ...location,
        id: String(_id),
      })),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
