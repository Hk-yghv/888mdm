import { Router } from 'express';

const router = Router();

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
