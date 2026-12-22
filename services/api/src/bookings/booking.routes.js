import { Router } from 'express';
import {
  bookingPaySchema,
  cancelBookingByCodeSchema,
  cancelBookingSchema,
  checkoutBookingSchema,
  myBookingsQuerySchema,
} from '@cinema/shared';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.js';
import { createRateLimiter, noStore, validateBody, validateQuery } from '../middlewares/security.js';
import { sendSuccess } from '../utils/errors.js';
import { cancelBookingByCode, cancelBookingById } from './booking-cancel.service.js';
import { listMyBookings } from './booking-lookup.service.js';
import { checkoutBooking, getBookingStatus, payBookingAttempt } from './booking.service.js';

export function createBookingTransactionRouter({ enableRateLimit = true } = {}) {
  const router = Router();
  const writeLimiter = enableRateLimit
    ? createRateLimiter({ windowMs: 60_000, limit: 30 })
    : (_req, _res, next) => next();
  const cancelByCodeLimiter = enableRateLimit
    ? createRateLimiter({ windowMs: 60_000, limit: 20 })
    : (_req, _res, next) => next();

  router.post(
    '/',
    noStore,
    writeLimiter,
    optionalAuthenticate,
    validateBody(checkoutBookingSchema),
    async (req, res, next) => {
      try {
        const result = await checkoutBooking({
          ...req.body,
          userId: req.user?.id ?? null,
          requestId: req.id ?? null,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/cancel-by-code',
    noStore,
    cancelByCodeLimiter,
    validateBody(cancelBookingByCodeSchema),
    async (req, res, next) => {
      try {
        const result = await cancelBookingByCode({
          ...req.body,
          requestId: req.id ?? null,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/me',
    noStore,
    authenticate,
    validateQuery(myBookingsQuerySchema),
    async (req, res, next) => {
      try {
        const { items, meta } = await listMyBookings({
          userId: req.user.id,
          ...req.validatedQuery,
        });
        return sendSuccess(res, 200, items, meta);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get('/:bookingId', optionalAuthenticate, async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const holdToken =
        (typeof req.query.holdToken === 'string' && req.query.holdToken.trim()) ||
        req.get('x-hold-token') ||
        null;

      const data = await getBookingStatus({
        bookingId: req.params.bookingId,
        holdToken,
        userId: req.user?.id ?? null,
        role: req.user?.role ?? null,
        cinemaId: req.user?.cinemaId ?? null,
      });
      return sendSuccess(res, 200, data);
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/:bookingId/pay',
    noStore,
    writeLimiter,
    optionalAuthenticate,
    validateBody(bookingPaySchema),
    async (req, res, next) => {
      try {
        const result = await payBookingAttempt({
          bookingId: req.params.bookingId,
          holdToken: req.body.holdToken ?? req.get('x-hold-token') ?? null,
          userId: req.user?.id ?? null,
          attemptId: req.body.attemptId ?? null,
          method: req.body.method,
          outcome: req.body.outcome,
          requestId: req.id ?? null,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/:bookingId/cancel',
    noStore,
    writeLimiter,
    optionalAuthenticate,
    validateBody(cancelBookingSchema),
    async (req, res, next) => {
      try {
        const result = await cancelBookingById({
          bookingId: req.params.bookingId,
          holdToken: req.get('x-hold-token') ?? null,
          userId: req.user?.id ?? null,
          role: req.user?.role ?? null,
          cinemaId: req.user?.cinemaId ?? null,
          reason: req.body.reason,
          requestId: req.id ?? null,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
