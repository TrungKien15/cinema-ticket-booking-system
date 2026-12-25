import { ROLES, revenueReportSchema } from '@cinema/shared';
import { db } from '../config/db.js';
import { AppError } from '../utils/errors.js';

function getVietnamDateBounds(from, to) {
  const fromStart = new Date(`${from}T00:00:00+07:00`);
  const toExclusive = new Date(new Date(`${to}T00:00:00+07:00`).getTime() + 86_400_000);
  return { fromStart, toExclusive };
}

const vnDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function toVietnamDateKey(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return vnDateFormatter.format(date);
}

function enumerateVietnamDateKeys(from, to) {
  const keys = [];
  const endMs = new Date(`${to}T00:00:00+07:00`).getTime();
  for (let ms = new Date(`${from}T00:00:00+07:00`).getTime(); ms <= endMs; ms += 86_400_000) {
    keys.push(vnDateFormatter.format(new Date(ms)));
  }
  return keys;
}

function clampRate(numerator, denominator) {
  if (!denominator || denominator <= 0) return 0;
  return Math.min(1, Math.max(0, Number((numerator / denominator).toFixed(4))));
}

export async function generateRevenueReport({ user, from, to, cinemaId = null }) {
  let scopedCinemaId = cinemaId;

  if (user.role === ROLES.MANAGER) {
    if (cinemaId && cinemaId !== user.cinemaId) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy rạp trong phạm vi quản lý.');
    }
    scopedCinemaId = user.cinemaId;
  } else if (cinemaId) {
    const cinema = await db('cinemas').where({ id: cinemaId }).first('id');
    if (!cinema) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu.');
    }
  }

  const { fromStart, toExclusive } = getVietnamDateBounds(from, to);

  const bookingsQuery = db('bookings as b')
    .join('showtimes as st', 'st.id', 'b.showtime_id')
    .join('movies as m', 'm.id', 'st.movie_id')
    .join('cinemas as c', 'c.id', 'b.cinema_id')
    .whereIn('b.status', ['confirmed', 'checked_in'])
    .whereRaw('COALESCE(b.paid_at, b.created_at) >= ?', [fromStart])
    .whereRaw('COALESCE(b.paid_at, b.created_at) < ?', [toExclusive])
    .select(
      'b.id',
      'b.cinema_id',
      'c.name as cinema_name',
      'st.movie_id',
      'm.title as movie_title',
      'b.total_amount_vnd',
      'b.paid_at',
      'b.created_at'
    );

  const showtimesQuery = db('showtimes as st')
    .join('rooms as r', 'r.id', 'st.room_id')
    .join('cinemas as c', 'c.id', 'st.cinema_id')
    .join('movies as m', 'm.id', 'st.movie_id')
    .whereNot('st.status', 'cancelled')
    .where('st.starts_at', '>=', fromStart)
    .where('st.starts_at', '<', toExclusive)
    .select(
      'st.id as showtime_id',
      'st.movie_id',
      'st.cinema_id',
      'st.room_id',
      'st.starts_at',
      'r.name as room_name',
      'r.total_rows',
      'r.total_cols',
      'c.name as cinema_name'
    );

  if (scopedCinemaId) {
    bookingsQuery.where('b.cinema_id', scopedCinemaId);
    showtimesQuery.where('st.cinema_id', scopedCinemaId);
  }

  const [bookings, showtimes] = await Promise.all([bookingsQuery, showtimesQuery]);
  const bookingIds = bookings.map((b) => b.id);
  const showtimeIds = showtimes.map((s) => s.showtime_id);
  const roomIds = [...new Set(showtimes.map((s) => s.room_id))];

  const [bookedSeatsForRevenue, bookingConcessions, roomSeatCounts, showtimeBookedSeats] = await Promise.all([
    bookingIds.length > 0
      ? db('booking_seats').whereIn('booking_id', bookingIds).where('status', 'booked').select('booking_id', 'price_vnd')
      : [],
    bookingIds.length > 0
      ? db('booking_concessions').whereIn('booking_id', bookingIds).select('booking_id', 'subtotal_vnd')
      : [],
    roomIds.length > 0
      ? db('seats').whereIn('room_id', roomIds).where('is_active', true).select('room_id', 'seat_type')
      : [],
    showtimeIds.length > 0
      ? db('booking_seats').whereIn('showtime_id', showtimeIds).where('status', 'booked').select('showtime_id')
      : [],
  ]);

  const seatsCountByBooking = new Map();
  let ticketRevenueVnd = 0;
  for (const row of bookedSeatsForRevenue) {
    ticketRevenueVnd += Number(row.price_vnd) || 0;
    seatsCountByBooking.set(row.booking_id, (seatsCountByBooking.get(row.booking_id) ?? 0) + 1);
  }

  let comboRevenueVnd = 0;
  for (const row of bookingConcessions) {
    comboRevenueVnd += Number(row.subtotal_vnd) || 0;
  }

  const movieStats = new Map();
  const cinemaStats = new Map();
  const dateStats = new Map(
    enumerateVietnamDateKeys(from, to).map((date) => [
      date,
      { date, revenueVnd: 0, ticketsSold: 0, seatsSold: 0, seatCapacity: 0 },
    ])
  );
  let revenueVnd = 0;
  let ticketsSold = 0;

  for (const booking of bookings) {
    const amount = Number(booking.total_amount_vnd) || 0;
    const seatCount = seatsCountByBooking.get(booking.id) ?? 0;
    revenueVnd += amount;
    ticketsSold += seatCount;

    const mEntry = movieStats.get(booking.movie_id) ?? {
      movieId: booking.movie_id,
      movieTitle: booking.movie_title,
      revenueVnd: 0,
      ticketsSold: 0,
    };
    mEntry.revenueVnd += amount;
    mEntry.ticketsSold += seatCount;
    movieStats.set(booking.movie_id, mEntry);

    const cEntry = cinemaStats.get(booking.cinema_id) ?? {
      cinemaId: booking.cinema_id,
      cinemaName: booking.cinema_name,
      revenueVnd: 0,
      ticketsSold: 0,
    };
    cEntry.revenueVnd += amount;
    cEntry.ticketsSold += seatCount;
    cinemaStats.set(booking.cinema_id, cEntry);

    const bookingDateKey = toVietnamDateKey(booking.paid_at ?? booking.created_at);
    const dEntry = bookingDateKey ? dateStats.get(bookingDateKey) : null;
    if (dEntry) {
      dEntry.revenueVnd += amount;
      dEntry.ticketsSold += seatCount;
    }
  }

  const activeSeatsPerRoom = new Map();
  for (const seat of roomSeatCounts) {
    activeSeatsPerRoom.set(seat.room_id, (activeSeatsPerRoom.get(seat.room_id) ?? 0) + 1);
  }

  const bookedPerShowtime = new Map();
  for (const row of showtimeBookedSeats) {
    bookedPerShowtime.set(row.showtime_id, (bookedPerShowtime.get(row.showtime_id) ?? 0) + 1);
  }

  const roomStats = new Map();
  const movieOccupancy = new Map();
  const cinemaOccupancy = new Map();
  let totalOccupancySeatsSold = 0;
  let totalSeatCapacity = 0;

  for (const st of showtimes) {
    const roomSeatCount = activeSeatsPerRoom.get(st.room_id) ?? Number(st.total_rows || 0) * Number(st.total_cols || 0);
    const sold = bookedPerShowtime.get(st.showtime_id) ?? 0;
    totalOccupancySeatsSold += sold;
    totalSeatCapacity += roomSeatCount;

    const rEntry = roomStats.get(st.room_id) ?? {
      roomId: st.room_id,
      roomName: st.room_name,
      cinemaName: st.cinema_name,
      showtimesCount: 0,
      seatsSold: 0,
      seatCapacity: 0,
    };
    rEntry.showtimesCount += 1;
    rEntry.seatsSold += sold;
    rEntry.seatCapacity += roomSeatCount;
    roomStats.set(st.room_id, rEntry);

    if (st.movie_id) {
      const mOcc = movieOccupancy.get(st.movie_id) ?? { seatsSold: 0, seatCapacity: 0 };
      mOcc.seatsSold += sold;
      mOcc.seatCapacity += roomSeatCount;
      movieOccupancy.set(st.movie_id, mOcc);
    }

    if (st.cinema_id) {
      const cOcc = cinemaOccupancy.get(st.cinema_id) ?? { seatsSold: 0, seatCapacity: 0 };
      cOcc.seatsSold += sold;
      cOcc.seatCapacity += roomSeatCount;
      cinemaOccupancy.set(st.cinema_id, cOcc);
    }

    const stDateKey = toVietnamDateKey(st.starts_at);
    const dEntry = stDateKey ? dateStats.get(stDateKey) : null;
    if (dEntry) {
      dEntry.seatsSold += sold;
      dEntry.seatCapacity += roomSeatCount;
    }
  }

  const byMovie = [...movieStats.values()]
    .map((m) => {
      const occ = movieOccupancy.get(m.movieId);
      return {
        ...m,
        occupancyRate: clampRate(occ?.seatsSold ?? 0, occ?.seatCapacity ?? 0),
      };
    })
    .sort((a, b) => b.revenueVnd - a.revenueVnd);

  const byCinema = [...cinemaStats.values()]
    .map((c) => {
      const occ = cinemaOccupancy.get(c.cinemaId);
      return {
        ...c,
        occupancyRate: clampRate(occ?.seatsSold ?? 0, occ?.seatCapacity ?? 0),
      };
    })
    .sort((a, b) => b.revenueVnd - a.revenueVnd);

  const byDate = [...dateStats.values()].map(({ date, revenueVnd: rev, ticketsSold: soldCount, seatsSold, seatCapacity }) => ({
    date,
    revenueVnd: rev,
    ticketsSold: soldCount,
    occupancyRate: clampRate(seatsSold, seatCapacity),
  }));

  const occupancyByRoom = [...roomStats.values()]
    .map((r) => ({
      ...r,
      occupancyRate: clampRate(r.seatsSold, r.seatCapacity),
    }))
    .sort((a, b) => b.occupancyRate - a.occupancyRate);

  return revenueReportSchema.parse({
    from,
    to,
    cinemaId: scopedCinemaId ?? null,
    summary: {
      revenueVnd,
      ticketRevenueVnd,
      comboRevenueVnd,
      ticketsSold,
      bookingsCount: bookings.length,
      occupancyRate: clampRate(totalOccupancySeatsSold, totalSeatCapacity),
    },
    byMovie,
    byCinema,
    byDate,
    occupancyByRoom,
  });
}
