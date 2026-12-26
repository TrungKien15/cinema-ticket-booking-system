import { ROLES, cancelBookingResponseSchema, sendCancellationSchema } from '@cinema/shared';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';
import { isUuid } from '../catalog/seat-layout.js';
import { evaluateCancellationPolicy } from './cancellation-policy.js';
import { requestPaymentRefund } from './payment-client.js';

async function notifyBookingCancelled(payload) {
  try {
    const body = sendCancellationSchema.parse(payload);
    const response = await fetch(`${env.NOTIFICATION_API_URL.replace(/\/+$/, '')}/notifications/send-cancellation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': env.INTERNAL_API_KEY,
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      logger.warn(
        { bookingId: payload.bookingId, status: response.status },
        'Notification API returned non-OK for cancellation email'
      );
    }
  } catch (err) {
    logger.warn({ bookingId: payload.bookingId, error: err?.message }, 'Could not deliver cancellation email');
  }
}

function canCancelBooking(booking, { holdToken = null, userId = null, role = null, cinemaId = null } = {}) {
  if (holdToken && booking.hold_token && holdToken === booking.hold_token) return true;
  if (userId && booking.user_id && userId === booking.user_id) return true;
  if (role === ROLES.ADMIN) return true;
  if (role === ROLES.MANAGER && cinemaId && cinemaId === booking.cinema_id) return true;
  return false;
}

async function loadBookingForCancellation(whereClause) {
  return db('bookings as b')
    .join('showtimes as st', 'st.id', 'b.showtime_id')
    .join('movies as m', 'm.id', 'st.movie_id')
    .join('rooms as r', 'r.id', 'st.room_id')
    .join('cinemas as c', 'c.id', 'b.cinema_id')
    .leftJoin('users as u', 'u.id', 'b.user_id')
    .where(whereClause)
    .first(
      'b.id',
      'b.booking_code',
      'b.hold_token',
      'b.user_id',
      'b.cinema_id',
      'b.customer_name',
      'b.customer_email',
      'b.total_amount_vnd',
      'b.status',
      'b.payment_intent_id',
      'st.status as showtime_status',
      'st.starts_at as showtime_starts_at',
      'm.title as movie_title',
      'r.name as room_name',
      'c.name as cinema_name',
      'u.email as account_email',
      'u.full_name as account_full_name'
    );
}

async function executeCancellation(booking, { reason, requestId = null }) {
  const policy = evaluateCancellationPolicy({
    bookingStatus: booking.status,
    showtimeStatus: booking.showtime_status,
    showtimeStartsAt: booking.showtime_starts_at,
    totalAmountVnd: booking.total_amount_vnd,
  });

  if (!policy.eligible) {
    throw new AppError(409, policy.code, policy.message);
  }

  if (!booking.payment_intent_id) {
    throw new AppError(409, 'PAYMENT_INTENT_MISSING', 'Đơn đặt vé chưa có mã giao dịch thanh toán để hoàn tiền');
  }

  const refund = await requestPaymentRefund({
    transactionCode: booking.payment_intent_id,
    refundRequestId: booking.id,
    amountVnd: policy.refundAmountVnd,
    reason,
    requestId,
  });

  const now = new Date();
  const txResult = await db.transaction(async (trx) => {
    const locked = await trx('bookings')
      .where({ id: booking.id })
      .forUpdate()
      .first('id', 'status');

    if (!locked) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
    }
    if (locked.status === 'cancelled') {
      throw new AppError(409, 'BOOKING_ALREADY_CANCELLED', 'Đơn đặt vé đã được hủy trước đó');
    }
    if (locked.status !== 'confirmed') {
      throw new AppError(409, 'BOOKING_NOT_CANCELLABLE', 'Chỉ có thể hủy đơn đặt vé đã thanh toán thành công');
    }

    const seatRows = await trx('booking_seats')
      .where({ booking_id: booking.id, status: 'booked' })
      .orderBy('seat_code', 'asc')
      .select('seat_code');

    await trx('bookings').where({ id: booking.id }).update({
      status: 'cancelled',
      cancelled_at: now,
      updated_at: now,
    });

    await trx('booking_seats')
      .where({ booking_id: booking.id, status: 'booked' })
      .update({ status: 'released' });

    return {
      cancelledAt: now,
      seatCodes: seatRows.map((row) => row.seat_code),
    };
  });

  const recipientEmail = (booking.customer_email || booking.account_email || '').trim();
  if (recipientEmail && txResult.seatCodes.length > 0) {
    const startsAtIso =
      booking.showtime_starts_at instanceof Date
        ? booking.showtime_starts_at.toISOString()
        : new Date(booking.showtime_starts_at).toISOString();

    await notifyBookingCancelled({
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      recipientEmail,
      customerName: (booking.customer_name || booking.account_full_name || '').trim() || null,
      cinemaName: booking.cinema_name,
      movieTitle: booking.movie_title,
      roomName: booking.room_name,
      showtimeStartsAt: startsAtIso,
      seatCodes: txResult.seatCodes,
      totalAmountVnd: booking.total_amount_vnd,
      refundAmountVnd: policy.refundAmountVnd,
      refundPercentage: policy.refundPercentage,
      cancelledAt: txResult.cancelledAt.toISOString(),
      reason: reason ?? null,
    });
  }

  return cancelBookingResponseSchema.parse({
    bookingId: booking.id,
    bookingCode: booking.booking_code,
    status: 'cancelled',
    refundPercentage: policy.refundPercentage,
    refundAmountVnd: policy.refundAmountVnd,
    refundId: refund.refundId,
    cancelledAt: txResult.cancelledAt.toISOString(),
    policyApplied: policy.policyApplied,
  });
}

export async function cancelBookingById({
  bookingId,
  holdToken = null,
  userId = null,
  role = null,
  cinemaId = null,
  reason,
  requestId = null,
}) {
  if (!isUuid(bookingId)) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
  }

  const booking = await loadBookingForCancellation({ 'b.id': bookingId });
  if (!booking || !canCancelBooking(booking, { holdToken, userId, role, cinemaId })) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
  }

  return executeCancellation(booking, { reason, requestId });
}

const REFUNDS_AT_ONCE = 5;

/** Refunds one ticket of a showtime that the cinema cancelled, and emails its holder. Never throws. */
export async function cancelBookingOfCancelledShowtime(bookingId) {
  try {
    const booking = await loadBookingForCancellation({ 'b.id': bookingId });
    if (booking?.showtime_status !== 'cancelled') return;
    await executeCancellation(booking, { reason: 'Rạp hủy suất chiếu' });
  } catch (err) {
    // The customer, or a payment that arrived meanwhile, may have cancelled it first.
    if (err?.code === 'BOOKING_ALREADY_CANCELLED') return;
    logger.error({ bookingId, code: err?.code, error: err?.message }, 'Could not refund a ticket of a cancelled showtime');
  }
}

/** Refunds the paid tickets of a cancelled showtime. A ticket that fails stays confirmed, so its holder can still cancel it. */
export async function cancelBookingsOfShowtime(showtimeId) {
  try {
    const bookings = await db('bookings').where({ showtime_id: showtimeId, status: 'confirmed' }).select('id');
    for (let start = 0; start < bookings.length; start += REFUNDS_AT_ONCE) {
      await Promise.all(bookings.slice(start, start + REFUNDS_AT_ONCE).map(({ id }) => cancelBookingOfCancelledShowtime(id)));
    }
  } catch (err) {
    logger.error({ showtimeId, error: err?.message }, 'Could not list the tickets of a cancelled showtime');
  }
}

export async function cancelBookingByCode({
  bookingCode,
  customerEmail,
  reason,
  requestId = null,
}) {
  const booking = await loadBookingForCancellation({ 'b.booking_code': bookingCode });
  const normalizedInputEmail = customerEmail.trim().toLowerCase();
  const bookingEmail = (booking?.customer_email || booking?.account_email || '').trim().toLowerCase();

  if (!booking || !bookingEmail || bookingEmail !== normalizedInputEmail) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
  }

  return executeCancellation(booking, { reason, requestId });
}
