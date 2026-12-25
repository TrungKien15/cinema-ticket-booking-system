import { ROLES, staffShowtimeAttendeesSchema } from '@cinema/shared';
import { db } from '../config/db.js';
import { isUuid } from '../catalog/seat-layout.js';
import { AppError } from '../utils/errors.js';

function toIso(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function getStaffShowtimeAttendees({ showtimeId, staffUser }) {
  if (!isUuid(showtimeId)) {
    throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu yêu cầu.');
  }

  const showtime = await db('showtimes as st')
    .join('movies as m', 'm.id', 'st.movie_id')
    .join('rooms as r', 'r.id', 'st.room_id')
    .where('st.id', showtimeId)
    .first(
      'st.id',
      'st.cinema_id',
      'st.starts_at',
      'st.format',
      'st.status',
      'm.title as movie_title',
      'r.name as room_name'
    );

  const canAccess =
    staffUser.role === ROLES.ADMIN ||
    (Boolean(staffUser.cinemaId) && showtime && staffUser.cinemaId === showtime.cinema_id);

  if (!showtime || !canAccess) {
    throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu tại rạp này.');
  }

  const bookings = await db('bookings as b')
    .leftJoin('users as u', 'u.id', 'b.user_id')
    .where('b.showtime_id', showtimeId)
    .whereIn('b.status', ['confirmed', 'checked_in'])
    .orderBy([
      { column: 'b.created_at', order: 'asc' },
      { column: 'b.id', order: 'asc' },
    ])
    .select(
      'b.id',
      'b.booking_code',
      'b.customer_name',
      'b.status',
      'b.checked_in_at',
      'u.full_name as account_full_name'
    );

  const bookingIds = bookings.map((b) => b.id);
  const seatRows =
    bookingIds.length > 0
      ? await db('booking_seats')
          .whereIn('booking_id', bookingIds)
          .where('status', 'booked')
          .orderBy('seat_code', 'asc')
          .select('booking_id', 'seat_code')
      : [];

  const seatsByBooking = new Map();
  for (const row of seatRows) {
    const list = seatsByBooking.get(row.booking_id) ?? [];
    list.push(row.seat_code);
    seatsByBooking.set(row.booking_id, list);
  }

  let ticketsSold = 0;
  let checkedIn = 0;
  const attendees = bookings.map((booking) => {
    const seats = seatsByBooking.get(booking.id) ?? [];
    ticketsSold += seats.length;
    if (booking.status === 'checked_in') {
      checkedIn += seats.length;
    }

    const customerName =
      String(booking.customer_name || booking.account_full_name || '').trim() || 'Khách vãng lai';

    return {
      bookingCode: booking.booking_code,
      customerName,
      seats,
      status: booking.status,
      checkedInAt: booking.checked_in_at ? toIso(booking.checked_in_at) : null,
    };
  });

  return staffShowtimeAttendeesSchema.parse({
    showtime: {
      id: showtime.id,
      movieTitle: showtime.movie_title,
      roomName: showtime.room_name,
      startsAt: toIso(showtime.starts_at),
      format: showtime.format,
      status: showtime.status,
    },
    summary: {
      ticketsSold,
      checkedIn,
    },
    attendees,
  });
}
