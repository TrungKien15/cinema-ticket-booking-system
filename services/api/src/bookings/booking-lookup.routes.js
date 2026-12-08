import { Router } from 'express';
import { bookingLookupSchema, bookingTicketSchema } from '@cinema/shared';
import { createRateLimiter, noStore, validateBody } from '../middlewares/security.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { findBookingTicket } from './booking-lookup.service.js';

export function createBookingLookupRouter({ enableRateLimit = true } = {}) {
  const router = Router();
  const rateLimit = enableRateLimit ? [createRateLimiter({ windowMs: 60_000, limit: 20 })] : [];

  router.post('/lookup', noStore, ...rateLimit, validateBody(bookingLookupSchema), async (req, res, next) => {
    try {
      const ticket = await findBookingTicket(req.body.bookingCode);
      if (!ticket) return sendError(res, 404, 'BOOKING_NOT_FOUND', 'Không tìm thấy vé theo mã đặt chỗ.');

      return sendSuccess(res, 200, bookingTicketSchema.parse(ticket));
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
