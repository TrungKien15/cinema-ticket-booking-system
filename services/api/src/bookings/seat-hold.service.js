import { randomBytes, randomUUID } from 'node:crypto';
import { db } from '../config/db.js';
import { AppError } from '../utils/errors.js';

export const HOLD_TTL_MS = 10 * 60 * 1000; // 10 minutes (K2.3)

const SEAT_MULTIPLIERS = {
  standard: 1,
  vip: 1.25,
  couple: 2.1,
};

function generateBookingCode() {
  return `CIN${randomBytes(4).toString('hex').toUpperCase()}`;
}

function getDayTypeVN(date) {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
  }).format(new Date(date));
  return weekday === 'Sat' || weekday === 'Sun' ? 'weekend' : 'weekday';
}

function computeSeatPrice(seatType, basePriceVnd, priceBySeatType) {
  if (priceBySeatType.has(seatType)) {
    return priceBySeatType.get(seatType);
  }
  const multiplier = SEAT_MULTIPLIERS[seatType] ?? 1;
  return Math.round((basePriceVnd * multiplier) / 5000) * 5000;
}

async function releaseExpiredShowtimeHolds(trx, showtimeId, now) {
  const expiredBookings = await trx('bookings')
    .where({ showtime_id: showtimeId, status: 'pending' })
    .whereNotNull('hold_expires_at')
    .where('hold_expires_at', '<=', now)
    .orderBy('id')
    .forUpdate()
    .select('id');

  if (expiredBookings.length === 0) return;
  const expiredIds = expiredBookings.map((b) => b.id);

  await trx('booking_seats')
    .whereIn('booking_id', expiredIds)
    .where('status', 'held')
    .update({ status: 'released' });

  await trx('bookings')
    .whereIn('id', expiredIds)
    .update({ status: 'expired', updated_at: now });
}

export async function holdSeats({ showtimeId, seatIds, holdToken = null, userId = null }) {
  const uniqueSeatIds = [...new Set(seatIds)];

  const showtime = await db('showtimes')
    .where({ id: showtimeId })
    .first('id', 'cinema_id', 'room_id', 'format', 'starts_at', 'base_price_vnd', 'status');

  if (!showtime) {
    throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu yêu cầu');
  }
  if (showtime.status !== 'on_sale' || new Date(showtime.starts_at).getTime() <= Date.now()) {
    throw new AppError(409, 'SHOWTIME_UNAVAILABLE', 'Suất chiếu không còn mở bán');
  }

  const dayType = getDayTypeVN(showtime.starts_at);
  const [seats, pricingRows] = await Promise.all([
    db('seats')
      .where({ room_id: showtime.room_id, is_active: true })
      .whereIn('id', uniqueSeatIds)
      .select('id', 'seat_code', 'seat_type'),
    db('pricing_rules')
      .where({ format: showtime.format, day_type: dayType, is_active: true })
      .select('seat_type', 'price_vnd'),
  ]);

  if (seats.length !== uniqueSeatIds.length) {
    throw new AppError(400, 'INVALID_SEATS', 'Một hoặc nhiều ghế không tồn tại trong phòng chiếu');
  }

  const priceBySeatType = new Map(pricingRows.map((r) => [r.seat_type, r.price_vnd]));
  const totalSeatAmountVnd = seats.reduce(
    (sum, s) => sum + computeSeatPrice(s.seat_type, showtime.base_price_vnd, priceBySeatType),
    0
  );

  const now = new Date();
  const expiresAt = new Date(now.getTime() + HOLD_TTL_MS);

  try {
    return await db.transaction(async (trx) => {
      await releaseExpiredShowtimeHolds(trx, showtimeId, now);

      let booking;
      if (holdToken) {
        booking = await trx('bookings')
          .where({ hold_token: holdToken, showtime_id: showtimeId })
          .forUpdate()
          .first('id', 'booking_code', 'hold_token', 'status', 'hold_expires_at');

        if (!booking || booking.status !== 'pending') {
          throw new AppError(409, 'HOLD_EXPIRED', 'Phiên giữ ghế đã hết hạn, vui lòng chọn lại ghế');
        }

        await trx('booking_seats')
          .where({ booking_id: booking.id, status: 'held' })
          .update({ status: 'released' });

        await trx('bookings')
          .where({ id: booking.id })
          .update({
            total_amount_vnd: totalSeatAmountVnd,
            hold_expires_at: expiresAt,
            user_id: userId ?? undefined,
            updated_at: now,
          });
      } else {
        const nextHoldToken = randomUUID();
        const [inserted] = await trx('bookings')
          .insert({
            booking_code: generateBookingCode(),
            hold_token: nextHoldToken,
            showtime_id: showtimeId,
            cinema_id: showtime.cinema_id,
            user_id: userId ?? null,
            total_amount_vnd: totalSeatAmountVnd,
            status: 'pending',
            hold_expires_at: expiresAt,
          })
          .returning(['id', 'booking_code', 'hold_token']);
        booking = inserted;
      }

      await trx('booking_seats').insert(
        seats.map((seat) => ({
          booking_id: booking.id,
          showtime_id: showtimeId,
          seat_id: seat.id,
          seat_code: seat.seat_code,
          seat_type: seat.seat_type,
          price_vnd: computeSeatPrice(seat.seat_type, showtime.base_price_vnd, priceBySeatType),
          status: 'held',
        }))
      );

      return {
        bookingId: booking.id,
        bookingCode: booking.booking_code,
        holdToken: booking.hold_token,
        expiresAt: expiresAt.toISOString(),
        serverTime: now.toISOString(),
        heldSeatIds: seats.map((s) => s.id),
        totalSeatAmountVnd,
      };
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err.code === '23505') {
      throw new AppError(409, 'SEAT_CONFLICT', 'Một hoặc nhiều ghế đã được người khác giữ hoặc đặt');
    }
    throw err;
  }
}

export async function releaseSeats({ showtimeId, holdToken }) {
  return db.transaction(async (trx) => {
    const query = trx('bookings').where({ hold_token: holdToken, status: 'pending' });
    if (showtimeId) query.where({ showtime_id: showtimeId });
    const booking = await query.forUpdate().first('id', 'showtime_id');

    if (!booking) {
      return { released: false, showtimeId: showtimeId ?? null, holdToken };
    }

    await trx('booking_seats')
      .where({ booking_id: booking.id, status: 'held' })
      .update({ status: 'released' });

    await trx('bookings')
      .where({ id: booking.id })
      .update({ status: 'expired', updated_at: new Date() });

    return { released: true, showtimeId: booking.showtime_id, holdToken };
  });
}
