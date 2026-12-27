import { ROLES, showtimeOpensAt, staffCheckInResultSchema } from '@cinema/shared';
import { db } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { verifyTicketVerificationToken } from '../bookings/ticket-token.js';

const BOOKING_STATE_ERRORS = {
  pending: ['BOOKING_NOT_PAID', 'Vé chưa được thanh toán.'],
  cancelled: ['BOOKING_CANCELLED', 'Vé đã bị hủy.'],
  expired: ['BOOKING_EXPIRED', 'Đơn đặt vé đã hết hạn giữ chỗ.'],
};

function toIso(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function checkInBooking({ bookingCode, verificationToken = null, staffUser }) {
  const normalizedCode = String(bookingCode || '').trim().toUpperCase();
  return db.transaction(async (trx) => {
    const booking = await trx('bookings as b')
      .join('showtimes as st', 'st.id', 'b.showtime_id')
      .join('movies as m', 'm.id', 'st.movie_id')
      .join('rooms as r', 'r.id', 'st.room_id')
      .join('cinemas as c', 'c.id', 'b.cinema_id')
      .leftJoin('users as u', 'u.id', 'b.user_id')
      .where('b.booking_code', normalizedCode)
      .forUpdate('b')
      .first(
        'b.id',
        'b.booking_code',
        'b.cinema_id',
        'b.status',
        'b.checked_in_at',
        'b.customer_name',
        'u.full_name as account_full_name',
        'm.title as movie_title',
        'c.name as cinema_name',
        'r.name as room_name',
        'st.starts_at',
        'st.format',
        'st.status as showtime_status'
      );

    const canAccessCinema =
      staffUser.role === ROLES.ADMIN ||
      (Boolean(staffUser.cinemaId) && booking && staffUser.cinemaId === booking.cinema_id);

    if (!booking || !canAccessCinema) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy vé tại rạp này.');
    }

    if (verificationToken && !verifyTicketVerificationToken(booking.id, booking.booking_code, verificationToken)) {
      throw new AppError(422, 'INVALID_TICKET_QR', 'Mã QR không hợp lệ hoặc đã bị chỉnh sửa.');
    }

    if (booking.status === 'checked_in') {
      throw new AppError(409, 'ALREADY_CHECKED_IN', 'Vé này đã được soát trước đó.', {
        checkedInAt: booking.checked_in_at ? toIso(booking.checked_in_at) : null,
      });
    }

    const mappedBookingError = BOOKING_STATE_ERRORS[booking.status];
    if (mappedBookingError) {
      throw new AppError(409, mappedBookingError[0], mappedBookingError[1]);
    }

    if (booking.showtime_status === 'cancelled') {
      throw new AppError(409, 'SHOWTIME_CANCELLED', 'Suất chiếu của vé đã bị hủy.');
    }
    if (booking.showtime_status === 'completed') {
      throw new AppError(409, 'SHOWTIME_COMPLETED', 'Suất chiếu của vé đã kết thúc.');
    }

    if (showtimeOpensAt(booking.starts_at) > new Date()) {
      throw new AppError(409, 'CHECK_IN_TOO_EARLY', 'Chỉ soát vé trong vòng 60 phút trước giờ chiếu.', {
        startsAt: toIso(booking.starts_at),
      });
    }

    const seatRows = await trx('booking_seats')
      .where({ booking_id: booking.id, status: 'booked' })
      .orderBy('seat_code', 'asc')
      .select('seat_code');

    const now = new Date();
    await trx('bookings').where({ id: booking.id }).update({
      status: 'checked_in',
      checked_in_at: now,
      checked_in_by: staffUser.id,
      updated_at: now,
    });

    const customerName =
      String(booking.customer_name || booking.account_full_name || '').trim() || 'Khách vãng lai';

    return staffCheckInResultSchema.parse({
      bookingCode: booking.booking_code,
      customerName,
      movieTitle: booking.movie_title,
      cinemaName: booking.cinema_name,
      roomName: booking.room_name,
      startsAt: toIso(booking.starts_at),
      format: booking.format,
      seats: seatRows.map((row) => row.seat_code),
      status: 'checked_in',
      checkedInAt: now.toISOString(),
    });
  });
}
