import { Router } from 'express';
import { ROLES, staffCheckInSchema, staffShowtimesQuerySchema } from '@cinema/shared';
import { getUserProfile } from '../auth/auth.service.js';
import { listShowtimes } from '../catalog/showtimes.service.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { createRateLimiter, noStore, validateBody, validateQuery } from '../middlewares/security.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import { checkInBooking } from './staff-checkin.service.js';
import { getStaffShowtimeAttendees } from './staff-showtimes.service.js';

export function createStaffCheckInRouter({ enableRateLimit = true } = {}) {
  const router = Router();
  const checkInLimiter = enableRateLimit
    ? createRateLimiter({ windowMs: 60_000, limit: 60 })
    : (_req, _res, next) => next();

  const requireStaffActor = [
    noStore,
    authenticate,
    async (req, _res, next) => {
      try {
        req.user = await getUserProfile(req.user.id);
        if (req.user.status !== 'active') {
          throw new AppError(403, 'FORBIDDEN', 'Tài khoản đã bị khóa.');
        }
        return next();
      } catch (err) {
        return next(err);
      }
    },
    authorize(ROLES.STAFF, ROLES.MANAGER, ROLES.ADMIN),
    (req, _res, next) => {
      if (req.user.role !== ROLES.ADMIN && !req.user.cinemaId) {
        return next(new AppError(403, 'FORBIDDEN', 'Tài khoản chưa được phân công rạp.'));
      }
      return next();
    },
  ];

  router.get('/showtimes', ...requireStaffActor, validateQuery(staffShowtimesQuerySchema), async (req, res, next) => {
    try {
      const query = { ...req.validatedQuery };
      if (req.user.role !== ROLES.ADMIN) {
        if (query.cinemaId && query.cinemaId !== req.user.cinemaId) {
          throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy rạp.');
        }
        query.cinemaId = req.user.cinemaId;
      }
      const { items, meta } = await listShowtimes(query);
      return sendSuccess(res, 200, items, meta);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/showtimes/:showtimeId/attendees', ...requireStaffActor, async (req, res, next) => {
    try {
      const data = await getStaffShowtimeAttendees({
        showtimeId: req.params.showtimeId,
        staffUser: req.user,
      });
      return sendSuccess(res, 200, data);
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/check-in',
    checkInLimiter,
    ...requireStaffActor,
    validateBody(staffCheckInSchema),
    async (req, res, next) => {
      try {
        const result = await checkInBooking({
          bookingCode: req.body.bookingCode,
          verificationToken: req.body.verificationToken ?? null,
          staffUser: req.user,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
