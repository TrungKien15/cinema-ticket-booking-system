import { Router } from 'express';
import {
  ROLES,
  showtimeCreateSchema,
  showtimeQuerySchema,
  showtimeUpdateSchema,
} from '@cinema/shared';
import { authenticate, authorize, scopeToCinema } from '../middlewares/auth.js';
import { validateBody, validateQuery } from '../middlewares/security.js';
import { sendSuccess } from '../utils/errors.js';
import {
  createShowtime,
  getShowtimeById,
  getShowtimeCinemaId,
  getShowtimeSeats,
  listShowtimes,
  updateShowtime,
} from './showtimes.service.js';

export function createShowtimesRouter() {
  const router = Router();

  router.get('/', validateQuery(showtimeQuerySchema), async (req, res, next) => {
    try {
      const { items, meta } = await listShowtimes({ ...req.validatedQuery, upcomingOnly: true });
      return sendSuccess(res, 200, items, meta);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:showtimeId', async (req, res, next) => {
    try {
      const showtime = await getShowtimeById(req.params.showtimeId);
      return sendSuccess(res, 200, showtime);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:showtimeId/seats', async (req, res, next) => {
    try {
      const holdToken = typeof req.query.holdToken === 'string' ? req.query.holdToken : undefined;
      const data = await getShowtimeSeats(req.params.showtimeId, { holdToken });
      return sendSuccess(res, 200, data);
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/',
    authenticate,
    authorize(ROLES.ADMIN, ROLES.MANAGER),
    validateBody(showtimeCreateSchema),
    scopeToCinema((req) => req.body.cinemaId),
    async (req, res, next) => {
      try {
        const created = await createShowtime(req.body);
        return sendSuccess(res, 201, created);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/:showtimeId',
    authenticate,
    authorize(ROLES.ADMIN, ROLES.MANAGER),
    validateBody(showtimeUpdateSchema),
    scopeToCinema((req) => getShowtimeCinemaId(req.params.showtimeId), {
      notFoundOnMismatch: true,
    }),
    async (req, res, next) => {
      try {
        const updated = await updateShowtime(req.params.showtimeId, req.body);
        return sendSuccess(res, 200, updated);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
