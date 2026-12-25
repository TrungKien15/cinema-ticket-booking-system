import { ROLES, adminBookingItemSchema } from '@cinema/shared';
import { db } from '../config/db.js';
import { buildPaginationMeta } from '../catalog/seat-layout.js';
import { AppError } from '../utils/errors.js';

function toIsoString(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function listAdminBookings({
  user,
  page = 1,
  pageSize = 20,
  status = 'all',
  cinemaId,
  showtimeId,
  from,
  to,
  q,
}) {
  let scopedCinemaId = cinemaId;
  if (user.role === ROLES.MANAGER) {
    if (cinemaId && cinemaId !== user.cinemaId) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy rạp trong phạm vi quản lý.');
    }
    scopedCinemaId = user.cinemaId;
  }

  const baseQuery = db('bookings as booking')
    .join('showtimes as showtime', 'showtime.id', 'booking.showtime_id')
    .join('movies as movie', 'movie.id', 'showtime.movie_id')
    .join('rooms as room', 'room.id', 'showtime.room_id')
    .join('cinemas as cinema', 'cinema.id', 'booking.cinema_id')
    .leftJoin('users as account', 'account.id', 'booking.user_id');

  if (scopedCinemaId) {
    baseQuery.where('booking.cinema_id', scopedCinemaId);
  }
  if (showtimeId) {
    baseQuery.where('booking.showtime_id', showtimeId);
  }
  if (status && status !== 'all') {
    baseQuery.where('booking.status', status);
  }
  if (from) {
    baseQuery.where('booking.created_at', '>=', new Date(`${from}T00:00:00+07:00`));
  }
  if (to) {
    const toExclusive = new Date(new Date(`${to}T00:00:00+07:00`).getTime() + 86_400_000);
    baseQuery.where('booking.created_at', '<', toExclusive);
  }
  if (q && q.trim()) {
    const pattern = `%${q.trim()}%`;
    baseQuery.where((qb) => {
      qb.where('booking.booking_code', 'ilike', pattern)
        .orWhere('booking.customer_name', 'ilike', pattern)
        .orWhere('booking.customer_email', 'ilike', pattern)
        .orWhere('account.full_name', 'ilike', pattern)
        .orWhere('account.email', 'ilike', pattern);
    });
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
    .select(
      db.raw(`coalesce(nullif(btrim(booking.customer_name), ''), account.full_name, '') as "customerName"`),
      db.raw(`coalesce(nullif(btrim(booking.customer_email), ''), account.email, '') as "customerEmail"`),
      db.raw(`coalesce(nullif(btrim(booking.customer_phone), ''), account.phone, '') as "customerPhone"`),
      db.raw(`array(
        select distinct seat.seat_code
        from booking_seats as seat
        where seat.booking_id = booking.id
        order by seat.seat_code
      ) as seats`),
    )
    .orderBy([
      { column: 'booking.created_at', order: 'desc' },
      { column: 'booking.id', order: 'desc' },
    ])
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const items = rows.map(({ startsAt, paidAt, createdAt, showtimeStatus, ...item }) =>
    adminBookingItemSchema.parse({
      ...item,
      posterUrl: item.posterUrl ?? null,
      seats: Array.isArray(item.seats) ? item.seats : [],
      startsAt: toIsoString(startsAt),
      paidAt: paidAt ? toIsoString(paidAt) : null,
      createdAt: toIsoString(createdAt),
      showtimeCancelled: showtimeStatus === 'cancelled',
      customerName: item.customerName ?? '',
      customerEmail: item.customerEmail ?? '',
      customerPhone: item.customerPhone ?? '',
    })
  );

  return {
    items,
    meta: buildPaginationMeta(page, pageSize, countRow?.total),
  };
}
