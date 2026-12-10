import { Router } from 'express';
import {
  ROLES,
  cinemaCreateSchema,
  cinemaQuerySchema,
  cinemaUpdateSchema,
  roomCreateSchema,
  seatLayoutUpdateSchema,
} from '@cinema/shared';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody, validateQuery } from '../middlewares/security.js';
import { sendSuccess } from '../utils/errors.js';
import {
  createCinema,
  createRoom,
  getCinemaById,
  getRoomSeats,
  listCinemas,
  listRoomsByCinema,
  updateCinema,
  updateRoomSeats,
} from './cinemas.service.js';

export function createCinemasRouter() {
  const router = Router();

  router.get('/', validateQuery(cinemaQuerySchema), async (req, res, next) => {
    try {
      const { items, meta } = await listCinemas(req.validatedQuery);
      return sendSuccess(res, 200, items, meta);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:cinemaId', async (req, res, next) => {
    try {
      const cinema = await getCinemaById(req.params.cinemaId);
      return sendSuccess(res, 200, cinema);
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/',
    authenticate,
    authorize(ROLES.ADMIN),
    validateBody(cinemaCreateSchema),
    async (req, res, next) => {
      try {
        const created = await createCinema(req.body);
        return sendSuccess(res, 201, created);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/:cinemaId',
    authenticate,
    authorize(ROLES.ADMIN),
    validateBody(cinemaUpdateSchema),
    async (req, res, next) => {
      try {
        const updated = await updateCinema(req.params.cinemaId, req.body);
        return sendSuccess(res, 200, updated);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get('/:cinemaId/rooms', async (req, res, next) => {
    try {
      const rooms = await listRoomsByCinema(req.params.cinemaId);
      return sendSuccess(res, 200, rooms);
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/:cinemaId/rooms',
    authenticate,
    authorize(ROLES.ADMIN),
    validateBody(roomCreateSchema),
    async (req, res, next) => {
      try {
        const room = await createRoom(req.params.cinemaId, req.body);
        return sendSuccess(res, 201, room);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}

export function createRoomsRouter() {
  const router = Router();

  router.get('/:roomId/seats', async (req, res, next) => {
    try {
      const data = await getRoomSeats(req.params.roomId);
      return sendSuccess(res, 200, data);
    } catch (err) {
      return next(err);
    }
  });

  router.put(
    '/:roomId/seats',
    authenticate,
    authorize(ROLES.ADMIN),
    validateBody(seatLayoutUpdateSchema),
    async (req, res, next) => {
      try {
        const data = await updateRoomSeats(req.params.roomId, req.body.seats);
        return sendSuccess(res, 200, data);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
