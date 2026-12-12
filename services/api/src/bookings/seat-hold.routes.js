import { Router } from 'express';
import { holdSeatsSchema, releaseSeatsSchema } from '@cinema/shared';
import { optionalAuthenticate } from '../middlewares/auth.js';
import { createRateLimiter, noStore, validateBody } from '../middlewares/security.js';
import { sendSuccess } from '../utils/errors.js';
import { holdSeats, releaseSeats } from './seat-hold.service.js';

export function createSeatHoldRouter({ enableRateLimit = true } = {}) {
  const router = Router();
  const holdLimiter = enableRateLimit
    ? createRateLimiter({ windowMs: 60_000, limit: 20 })
    : (_req, _res, next) => next();

  router.post(
    '/hold',
    noStore,
    holdLimiter,
    optionalAuthenticate,
    validateBody(holdSeatsSchema),
    async (req, res, next) => {
      try {
        const result = await holdSeats({
          ...req.body,
          userId: req.user?.id ?? null,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/release',
    noStore,
    validateBody(releaseSeatsSchema),
    async (req, res, next) => {
      try {
        const result = await releaseSeats(req.body);
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
