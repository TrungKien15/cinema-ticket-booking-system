import { randomUUID } from 'node:crypto';
import { ROLES } from '@cinema/shared';
import { db } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { isUuid } from '../catalog/seat-layout.js';
import { requestPaymentIntent, submitPaymentAttempt } from './payment-client.js';
import { signTicketVerificationToken } from './ticket-token.js';

async function expireStaleBooking(trx, bookingId, now) {
  await trx('booking_seats')
    .where({ booking_id: bookingId, status: 'held' })
    .update({ status: 'released' });

  await trx('bookings')
    .where({ id: bookingId, status: 'pending' })
    .update({ status: 'expired', updated_at: now });
}

function mergeRequestedCombos(combos = []) {
  const quantities = new Map();
  for (const item of combos) {
    quantities.set(item.concessionId, (quantities.get(item.concessionId) ?? 0) + item.quantity);
  }
  return quantities;
}

function hasBookingOwnership(booking, { holdToken = null, userId = null } = {}) {
  const tokenMatches = Boolean(holdToken && booking.hold_token && holdToken === booking.hold_token);
  const ownerMatches = Boolean(userId && booking.user_id && userId === booking.user_id);
  return tokenMatches || ownerMatches;
}

function canReadBooking(booking, actor = {}) {
  if (hasBookingOwnership(booking, actor)) return true;
  if (actor.role === ROLES.ADMIN) return true;
  if (
    (actor.role === ROLES.MANAGER || actor.role === ROLES.STAFF) &&
    actor.cinemaId &&
    actor.cinemaId === booking.cinema_id
  ) {
    return true;
  }
  return false;
}

export async function checkoutBooking({
  holdToken,
  customerName,
  customerEmail,
  customerPhone,
  combos = [],
  userId = null,
  requestId = null,
}) {
  const requestedCombos = mergeRequestedCombos(combos);
  const concessionIds = [...requestedCombos.keys()];

  const snapshot = await db.transaction(async (trx) => {
    const booking = await trx('bookings')
      .where({ hold_token: holdToken })
      .forUpdate()
      .first(
        'id',
        'booking_code',
        'hold_token',
        'showtime_id',
        'user_id',
        'total_amount_vnd',
        'status',
        'hold_expires_at',
        'payment_intent_id'
      );

    if (!booking) {
      throw new AppError(404, 'HOLD_NOT_FOUND', 'Không tìm thấy phiên giữ ghế');
    }

    const now = new Date();
    const isExpired = !booking.hold_expires_at || new Date(booking.hold_expires_at).getTime() <= now.getTime();
    if (booking.status !== 'pending' || isExpired) {
      if (booking.status === 'pending') {
        await expireStaleBooking(trx, booking.id, now);
      }
      throw new AppError(409, 'HOLD_EXPIRED', 'Phiên giữ ghế đã hết hạn, vui lòng chọn lại ghế');
    }

    const heldSeats = await trx('booking_seats')
      .where({ booking_id: booking.id, status: 'held' })
      .orderBy('seat_code', 'asc')
      .select('seat_code', 'price_vnd');

    if (heldSeats.length === 0) {
      throw new AppError(409, 'HOLD_EXPIRED', 'Không còn ghế đang giữ trong phiên này');
    }

    const seatTotalVnd = heldSeats.reduce((sum, s) => sum + Number(s.price_vnd), 0);

    const activeConcessions =
      concessionIds.length > 0
        ? await trx('concessions')
            .whereIn('id', concessionIds)
            .where({ is_active: true })
            .select('id', 'name', 'price_vnd')
        : [];

    if (activeConcessions.length !== concessionIds.length) {
      throw new AppError(400, 'INVALID_CONCESSIONS', 'Một hoặc nhiều combo không hợp lệ hoặc đã ngừng bán');
    }

    const concessionById = new Map(activeConcessions.map((c) => [c.id, c]));
    let comboTotalVnd = 0;
    const concessionInsertRows = [];
    const combosSummary = [];

    for (const [concessionId, quantity] of requestedCombos.entries()) {
      const concession = concessionById.get(concessionId);
      const subtotalVnd = concession.price_vnd * quantity;
      comboTotalVnd += subtotalVnd;
      concessionInsertRows.push({
        booking_id: booking.id,
        concession_id: concessionId,
        quantity,
        unit_price_vnd: concession.price_vnd,
        subtotal_vnd: subtotalVnd,
      });
      combosSummary.push({
        concessionId,
        name: concession.name,
        quantity,
        unitPriceVnd: concession.price_vnd,
        subtotalVnd,
      });
    }

    const totalAmountVnd = seatTotalVnd + comboTotalVnd;

    if (booking.payment_intent_id && booking.total_amount_vnd !== totalAmountVnd) {
      throw new AppError(
        409,
        'PAYMENT_INTENT_CONFLICT',
        'Phiên thanh toán đã được khởi tạo với số tiền khác, vui lòng giữ ghế lại'
      );
    }

    const bookingUpdate = {
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      total_amount_vnd: totalAmountVnd,
      updated_at: now,
    };
    if (userId && !booking.user_id) {
      bookingUpdate.user_id = userId;
    }

    await trx('bookings').where({ id: booking.id }).update(bookingUpdate);
    await trx('booking_concessions').where({ booking_id: booking.id }).del();
    if (concessionInsertRows.length > 0) {
      await trx('booking_concessions').insert(concessionInsertRows);
    }

    return {
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      holdToken: booking.hold_token,
      seatTotalVnd,
      comboTotalVnd,
      totalAmountVnd,
      seatCodes: heldSeats.map((s) => s.seat_code),
      combosSummary,
    };
  });

  const payment = await requestPaymentIntent({
    bookingId: snapshot.bookingId,
    amountVnd: snapshot.totalAmountVnd,
    requestId,
  });

  await db('bookings')
    .where({ id: snapshot.bookingId, status: 'pending' })
    .update({
      payment_intent_id: payment.transactionCode,
      hold_expires_at: new Date(payment.expiresAt),
      updated_at: new Date(),
    });

  return {
    bookingId: snapshot.bookingId,
    bookingCode: snapshot.bookingCode,
    holdToken: snapshot.holdToken,
    status: 'pending',
    seatTotalVnd: snapshot.seatTotalVnd,
    comboTotalVnd: snapshot.comboTotalVnd,
    totalAmountVnd: snapshot.totalAmountVnd,
    seatCodes: snapshot.seatCodes,
    combos: snapshot.combosSummary,
    holdExpiresAt: payment.expiresAt,
    payment,
  };
}

export async function payBookingAttempt({
  bookingId,
  holdToken = null,
  userId = null,
  attemptId = null,
  method,
  outcome = 'succeeded',
  requestId = null,
}) {
  if (!isUuid(bookingId)) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
  }

  const booking = await db('bookings')
    .where({ id: bookingId })
    .first(
      'id',
      'booking_code',
      'hold_token',
      'user_id',
      'status',
      'hold_expires_at',
      'payment_intent_id'
    );

  if (!booking || !hasBookingOwnership(booking, { holdToken, userId })) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
  }

  if (booking.status !== 'pending') {
    throw new AppError(409, 'BOOKING_NOT_PENDING', 'Đơn đặt vé không còn ở trạng thái chờ thanh toán');
  }

  if (!booking.hold_expires_at || new Date(booking.hold_expires_at).getTime() <= Date.now()) {
    throw new AppError(409, 'HOLD_EXPIRED', 'Phiên giữ ghế đã hết hạn');
  }

  if (!booking.payment_intent_id) {
    throw new AppError(409, 'PAYMENT_INTENT_MISSING', 'Đơn đặt vé chưa khởi tạo phiên thanh toán');
  }

  const attempt = await submitPaymentAttempt({
    transactionCode: booking.payment_intent_id,
    attemptId: attemptId ?? randomUUID(),
    method,
    outcome,
    requestId,
  });

  return {
    bookingId: booking.id,
    bookingCode: booking.booking_code,
    ...attempt,
  };
}

export async function getBookingStatus({
  bookingId,
  holdToken = null,
  userId = null,
  role = null,
  cinemaId = null,
}) {
  if (!isUuid(bookingId)) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
  }

  const booking = await db('bookings as b')
    .join('showtimes as st', 'st.id', 'b.showtime_id')
    .join('movies as m', 'm.id', 'st.movie_id')
    .join('rooms as r', 'r.id', 'st.room_id')
    .join('cinemas as c', 'c.id', 'b.cinema_id')
    .where('b.id', bookingId)
    .first(
      'b.id',
      'b.booking_code',
      'b.hold_token',
      'b.user_id',
      'b.cinema_id',
      'b.customer_name',
      'b.status',
      'b.total_amount_vnd',
      'b.payment_intent_id',
      'b.hold_expires_at',
      'b.paid_at',
      'm.title as movie_title',
      'c.name as cinema_name',
      'c.address as cinema_address',
      'r.name as room_name',
      'st.format',
      'st.starts_at'
    );

  if (!booking || !canReadBooking(booking, { holdToken, userId, role, cinemaId })) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé');
  }

  const [seatRows, comboRows] = await Promise.all([
    db('booking_seats')
      .where({ booking_id: booking.id })
      .whereIn('status', ['held', 'booked'])
      .orderBy('seat_code', 'asc')
      .select('seat_code', 'seat_type', 'price_vnd', 'status'),
    db('booking_concessions as bc')
      .join('concessions as co', 'co.id', 'bc.concession_id')
      .where('bc.booking_id', booking.id)
      .select('co.id', 'co.name', 'bc.quantity', 'bc.unit_price_vnd', 'bc.subtotal_vnd'),
  ]);

  return {
    bookingId: booking.id,
    bookingCode: booking.booking_code,
    status: booking.status,
    customerName: booking.customer_name ?? null,
    movieTitle: booking.movie_title,
    cinemaName: booking.cinema_name,
    cinemaAddress: booking.cinema_address,
    roomName: booking.room_name,
    format: booking.format,
    startsAt:
      booking.starts_at instanceof Date
        ? booking.starts_at.toISOString()
        : new Date(booking.starts_at).toISOString(),
    totalAmountVnd: booking.total_amount_vnd,
    paymentIntentId: booking.payment_intent_id ?? null,
    holdExpiresAt: booking.hold_expires_at ? new Date(booking.hold_expires_at).toISOString() : null,
    paidAt: booking.paid_at ? new Date(booking.paid_at).toISOString() : null,
    ...(['confirmed', 'checked_in'].includes(booking.status)
      ? { verificationToken: signTicketVerificationToken(booking.id, booking.booking_code) }
      : {}),
    seats: seatRows.map((s) => s.seat_code),
    combos: comboRows.map((c) => ({
      concessionId: c.id,
      name: c.name,
      quantity: c.quantity,
      unitPriceVnd: c.unit_price_vnd,
      subtotalVnd: c.subtotal_vnd,
    })),
  };
}
