import { Router } from 'express';
import { z } from 'zod';
import { schedulingCreateSchema, schedulingQuerySchema, schedulingUpdateSchema } from '@cinema/shared';
import { scopeToCinema } from '../middlewares/auth.js';
import { validateBody, validateQuery } from '../middlewares/security.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import { listRoomsByCinema } from '../catalog/cinemas.service.js';
import { createShowtime, getShowtimeCinemaId, listShowtimes, updateShowtime } from '../catalog/showtimes.service.js';

export function createAdminShowtimesRouter() {
  const router = Router();
  router.get('/', validateQuery(schedulingQuerySchema), async (req, res, next) => {
    try {
      const query = { ...req.validatedQuery };
      if (req.user.role === 'manager') {
        if (query.cinemaId && query.cinemaId !== req.user.cinemaId) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy rạp.');
        query.cinemaId = req.user.cinemaId;
      }
      const { items, meta } = await listShowtimes(query);
      return sendSuccess(res, 200, items, meta);
    } catch (error) { return next(error); }
  });
  router.get('/rooms', validateQuery(z.object({ cinemaId: z.uuid() })),
    scopeToCinema((req) => req.validatedQuery.cinemaId, { notFoundOnMismatch: true }), async (req, res, next) => {
      try {
        const rooms = await listRoomsByCinema(req.validatedQuery.cinemaId);
        return sendSuccess(res, 200, rooms.filter((room) => room.isActive));
      } catch (error) { return next(error); }
    });
  router.post('/', validateBody(schedulingCreateSchema),
    scopeToCinema((req) => req.body.cinemaId, { notFoundOnMismatch: true }), async (req, res, next) => {
      try { return sendSuccess(res, 201, await createShowtime(req.body)); }
      catch (error) { return next(error); }
    });
  router.patch('/:id', validateBody(schedulingUpdateSchema),
    scopeToCinema((req) => getShowtimeCinemaId(req.params.id), { notFoundOnMismatch: true }), async (req, res, next) => {
      try { return sendSuccess(res, 200, await updateShowtime(req.params.id, req.body)); }
      catch (error) { return next(error); }
    });
  return router;
}
