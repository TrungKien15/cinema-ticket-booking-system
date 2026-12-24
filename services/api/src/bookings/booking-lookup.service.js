import { db } from '../config/db.js';
import { buildPaginationMeta } from '../catalog/seat-layout.js';

function bookingTicketQuery() {
  return db('bookings as booking')
    .join('showtimes as showtime', 'showtime.id', 'booking.showtime_id')
    .join('movies as movie', 'movie.id', 'showtime.movie_id')
    .join('rooms as room', 'room.id', 'showtime.room_id')
    .join('cinemas as cinema', 'cinema.id', 'booking.cinema_id');
}

function toIsoString(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function listMyBookings({ userId, page = 1, pageSize = 20, status = 'all' }) {
  const baseQuery = bookingTicketQuery().where('booking.user_id', userId);
  if (status !== 'all') {
    baseQuery.where('booking.status', status);
  }

  const countRow = await baseQuery.clone().count({ total: 'booking.id' }).first();
  const rows = await baseQuery
    .select({
      id: 'booking.id',
      bookingCode: 'booking.booking_code',
      movieId: 'movie.id',
      movieTitle: 'movie.title',
      posterUrl: 'movie.poster_url',
      cinemaName: 'cinema.name',
      cinemaAddress: 'cinema.address',
      roomName: 'room.name',
      startsAt: 'showtime.starts_at',
      format: 'showtime.format',
      status: 'booking.status',
      totalAmountVnd: 'booking.total_amount_vnd',
      paidAt: 'booking.paid_at',
      createdAt: 'booking.created_at',
      showtimeStatus: 'showtime.status',
    })
    .select(db.raw(`array(
      select distinct seat.seat_code
      from booking_seats as seat
      where seat.booking_id = booking.id
      order by seat.seat_code
    ) as seats`))
    .orderBy([
      { column: 'booking.created_at', order: 'desc' },
      { column: 'booking.id', order: 'desc' },
    ])
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const items = rows.map(({ startsAt, paidAt, createdAt, showtimeStatus, ...item }) => ({
    ...item,
    posterUrl: item.posterUrl ?? null,
    seats: Array.isArray(item.seats) ? item.seats : [],
    startsAt: toIsoString(startsAt),
    paidAt: paidAt ? toIsoString(paidAt) : null,
    createdAt: toIsoString(createdAt),
    showtimeCancelled: showtimeStatus === 'cancelled',
  }));

  return {
    items,
    meta: buildPaginationMeta(page, pageSize, countRow?.total),
  };
}

export async function findBookingTicket(bookingCode) {
  const normalizedCode = String(bookingCode || '').trim().toUpperCase();
  const booking = await bookingTicketQuery()
    .where('booking.booking_code', normalizedCode)
    .select({
      bookingCode: 'booking.booking_code',
      movieTitle: 'movie.title',
      cinemaName: 'cinema.name',
      cinemaAddress: 'cinema.address',
      roomName: 'room.name',
      startsAt: 'showtime.starts_at',
      format: 'showtime.format',
      status: 'booking.status',
      totalAmountVnd: 'booking.total_amount_vnd',
      paidAt: 'booking.paid_at',
      showtimeStatus: 'showtime.status',
    })
    .select(db.raw(`array(
      select distinct seat.seat_code
      from booking_seats as seat
      where seat.booking_id = booking.id
      order by seat.seat_code
    ) as seats`))
    .first();

  if (!booking) return null;

  const { startsAt, paidAt, showtimeStatus, ...ticket } = booking;
  return {
    ...ticket,
    startsAt: startsAt.toISOString(),
    paidAt: paidAt?.toISOString() ?? null,
    showtimeCancelled: showtimeStatus === 'cancelled',
  };
}

export async function findBookingTicketForDelivery(bookingId) {
  const booking = await bookingTicketQuery()
    .leftJoin('users as customer', 'customer.id', 'booking.user_id')
    .where('booking.id', bookingId)
    .whereIn('booking.status', ['confirmed', 'checked_in'])
    .select({
      bookingId: 'booking.id',
      bookingCode: 'booking.booking_code',
      movieTitle: 'movie.title',
      cinemaName: 'cinema.name',
      roomName: 'room.name',
      showtimeStartsAt: 'showtime.starts_at',
    })
    .select(
      db.raw(`coalesce(nullif(btrim(booking.customer_email), ''), customer.email) as "recipientEmail"`),
      db.raw(`coalesce(nullif(btrim(booking.customer_name), ''), customer.full_name) as "customerName"`),
    )
    .select(db.raw(`array(
      select seat.seat_code
      from booking_seats as seat
      where seat.booking_id = booking.id and seat.status = 'booked'
      order by seat.seat_code
    ) as "seatCodes"`))
    .select(db.raw(`coalesce((
      select json_agg(json_build_object('name', concession.name, 'quantity', item.quantity)
        order by concession.name, item.id)
      from booking_concessions as item
      join concessions as concession on concession.id = item.concession_id
      where item.booking_id = booking.id
    ), '[]'::json) as combos`))
    .first();

  return booking && { ...booking, showtimeStartsAt: booking.showtimeStartsAt.toISOString() };
}
