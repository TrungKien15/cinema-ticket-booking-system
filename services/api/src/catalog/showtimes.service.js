import { db } from '../config/db.js';
import { showtimeLifecycle, showtimeOpensAt } from '@cinema/shared';
import { AppError } from '../utils/errors.js';
import { cancelBookingsOfShowtime } from '../bookings/booking-cancel.service.js';
import { getLowestPrices, loadPricingRules, seatPriceVnd } from './pricing.js';
import { buildPaginationMeta, isUuid } from './seat-layout.js';

function toIsoString(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapShowtimeRow(row, totalSeats = 0, occupiedSeats = 0, minPriceVnd = null) {
  return {
    id: row.id,
    movieId: row.movie_id,
    movieTitle: row.movie_title ?? undefined,
    moviePosterUrl: row.movie_poster_url ?? undefined,
    movieDurationMinutes: row.movie_duration_minutes ?? undefined,
    movieAgeRating: row.movie_age_rating ?? undefined,
    cinemaId: row.cinema_id,
    cinemaName: row.cinema_name ?? undefined,
    cinemaAddress: row.cinema_address ?? undefined,
    roomId: row.room_id,
    roomName: row.room_name ?? undefined,
    format: row.format,
    startsAt: toIsoString(row.starts_at),
    endsAt: toIsoString(row.ends_at),
    basePriceVnd: row.base_price_vnd,
    minPriceVnd,
    status: row.status,
    totalSeats,
    availableSeats: Math.max(0, totalSeats - occupiedSeats),
  };
}

function applySlotFilter(query, slot) {
  const hourExpr = "EXTRACT(HOUR FROM showtimes.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')";
  if (slot === 'morning') query.whereRaw(`${hourExpr} < 12`);
  else if (slot === 'afternoon') query.whereRaw(`${hourExpr} >= 12 AND ${hourExpr} < 17`);
  else if (slot === 'evening') query.whereRaw(`${hourExpr} >= 17 AND ${hourExpr} < 22`);
  else if (slot === 'late') query.whereRaw(`${hourExpr} >= 22`);
}

async function getSeatStatsForShowtimes(rows) {
  if (rows.length === 0) {
    return { totalByRoom: new Map(), occupiedByShowtime: new Map() };
  }

  const roomIds = [...new Set(rows.map((r) => r.room_id))];
  const showtimeIds = rows.map((r) => r.id);

  const [roomCounts, occupiedCounts] = await Promise.all([
    db('seats')
      .whereIn('room_id', roomIds)
      .where('is_active', true)
      .groupBy('room_id')
      .select('room_id')
      .count({ total: 'id' }),
    db('booking_seats as bs')
      .join('bookings as b', 'b.id', 'bs.booking_id')
      .whereIn('bs.showtime_id', showtimeIds)
      .where((qb) => {
        qb.where('bs.status', 'booked').orWhere((heldQb) => {
          heldQb.where('bs.status', 'held').andWhere('b.hold_expires_at', '>', db.fn.now());
        });
      })
      .groupBy('bs.showtime_id')
      .select('bs.showtime_id')
      .count({ occupied: 'bs.id' }),
  ]);

  const totalByRoom = new Map(roomCounts.map((r) => [r.room_id, Number(r.total) || 0]));
  const occupiedByShowtime = new Map(
    occupiedCounts.map((r) => [r.showtime_id, Number(r.occupied) || 0])
  );

  return { totalByRoom, occupiedByShowtime };
}

export async function listShowtimes({
  page = 1,
  pageSize = 20,
  movieId,
  cinemaId,
  date,
  format,
  slot,
  status = 'on_sale',
  upcomingOnly = false,
}) {
  const baseQuery = db('showtimes')
    .join('cinemas', 'cinemas.id', 'showtimes.cinema_id')
    .join('rooms', 'rooms.id', 'showtimes.room_id')
    .join('movies', 'movies.id', 'showtimes.movie_id');

  if (status && status !== 'all') {
    baseQuery.where('showtimes.status', status);
  }
  if (upcomingOnly) {
    baseQuery.where('showtimes.starts_at', '>', db.fn.now());
  }
  if (movieId) baseQuery.where('showtimes.movie_id', movieId);
  if (cinemaId) baseQuery.where('showtimes.cinema_id', cinemaId);
  if (format) baseQuery.where('showtimes.format', format);
  if (date) {
    baseQuery.whereRaw("DATE(showtimes.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh') = ?", [date]);
  }
  if (slot) {
    applySlotFilter(baseQuery, slot);
  }

  const countResult = await baseQuery.clone().count({ total: 'showtimes.id' }).first();
  const rows = await baseQuery
    .clone()
    .orderBy('showtimes.starts_at', 'asc')
    .orderBy('showtimes.id', 'asc')
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .select(
      'showtimes.id',
      'showtimes.movie_id',
      'showtimes.cinema_id',
      'showtimes.room_id',
      'showtimes.format',
      'showtimes.starts_at',
      'showtimes.ends_at',
      'showtimes.base_price_vnd',
      'showtimes.status',
      'cinemas.name as cinema_name',
      'cinemas.address as cinema_address',
      'rooms.name as room_name',
      'movies.title as movie_title',
      'movies.poster_url as movie_poster_url',
      'movies.duration_minutes as movie_duration_minutes',
      'movies.age_rating as movie_age_rating'
    );

  const { totalByRoom, occupiedByShowtime } = await getSeatStatsForShowtimes(rows);
  const lowestPrices = await getLowestPrices(rows);
  const items = rows.map((row) =>
    mapShowtimeRow(
      row,
      totalByRoom.get(row.room_id) ?? 0,
      occupiedByShowtime.get(row.id) ?? 0,
      lowestPrices.get(row.id)
    )
  );

  return {
    items,
    meta: buildPaginationMeta(page, pageSize, countResult?.total),
  };
}

export async function getShowtimeById(showtimeId) {
  if (!isUuid(showtimeId)) {
    throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu yêu cầu');
  }

  const row = await db('showtimes')
    .join('cinemas', 'cinemas.id', 'showtimes.cinema_id')
    .join('rooms', 'rooms.id', 'showtimes.room_id')
    .join('movies', 'movies.id', 'showtimes.movie_id')
    .where('showtimes.id', showtimeId)
    .first(
      'showtimes.id',
      'showtimes.movie_id',
      'showtimes.cinema_id',
      'showtimes.room_id',
      'showtimes.format',
      'showtimes.starts_at',
      'showtimes.ends_at',
      'showtimes.base_price_vnd',
      'showtimes.status',
      'cinemas.name as cinema_name',
      'cinemas.address as cinema_address',
      'rooms.name as room_name',
      'movies.title as movie_title',
      'movies.poster_url as movie_poster_url',
      'movies.duration_minutes as movie_duration_minutes',
      'movies.age_rating as movie_age_rating'
    );

  if (!row) {
    throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu yêu cầu');
  }

  const { totalByRoom, occupiedByShowtime } = await getSeatStatsForShowtimes([row]);
  const lowestPrices = await getLowestPrices([row]);
  return mapShowtimeRow(
    row,
    totalByRoom.get(row.room_id) ?? 0,
    occupiedByShowtime.get(row.id) ?? 0,
    lowestPrices.get(row.id)
  );
}

export async function getShowtimeSeats(showtimeId, { holdToken } = {}) {
  const showtime = await getShowtimeById(showtimeId);

  const [roomSeats, activeBookingSeats, pricingRules] = await Promise.all([
    db('seats')
      .where({ room_id: showtime.roomId, is_active: true })
      .orderBy([
        { column: 'row_label', order: 'asc' },
        { column: 'seat_number', order: 'asc' },
      ])
      .select('id', 'row_label', 'seat_number', 'seat_code', 'seat_type'),
    db('booking_seats as bs')
      .join('bookings as b', 'b.id', 'bs.booking_id')
      .where('bs.showtime_id', showtimeId)
      .where((qb) => {
        qb.where('bs.status', 'booked').orWhere((heldQb) => {
          heldQb.where('bs.status', 'held').andWhere('b.hold_expires_at', '>', db.fn.now());
        });
      })
      .select('bs.seat_id', 'bs.status', 'b.booking_code', 'b.hold_token'),
    loadPricingRules(showtime.format),
  ]);

  const pricedShowtime = { format: showtime.format, starts_at: showtime.startsAt, base_price_vnd: showtime.basePriceVnd };
  const occupiedBySeatId = new Map(activeBookingSeats.map((s) => [s.seat_id, s]));

  const seats = roomSeats.map((seat) => {
    const occupied = occupiedBySeatId.get(seat.id);
    const status = occupied ? occupied.status : 'available';
    const isHeldByMe = Boolean(
      holdToken && occupied && (occupied.hold_token === holdToken || occupied.booking_code === holdToken)
    );

    return {
      id: seat.id,
      rowLabel: seat.row_label,
      seatNumber: seat.seat_number,
      seatCode: seat.seat_code,
      seatType: seat.seat_type,
      status,
      isHeldByMe,
      priceVnd: seatPriceVnd(pricingRules, pricedShowtime, seat.seat_type),
    };
  });

  return {
    showtimeId: showtime.id,
    roomName: showtime.roomName,
    format: showtime.format,
    basePriceVnd: showtime.basePriceVnd,
    seats,
  };
}

export async function getShowtimeCinemaId(showtimeId) {
  if (!isUuid(showtimeId)) return null;
  const row = await db('showtimes').where({ id: showtimeId }).first('cinema_id');
  return row?.cinema_id ?? null;
}

function assertFutureStart(startsAt) {
  if (startsAt.getTime() <= Date.now()) {
    throw new AppError(422, 'SHOWTIME_IN_PAST', 'Giờ bắt đầu phải ở tương lai.');
  }
}

export async function createShowtime(data) {
  const id = await db.transaction(async (trx) => {
    const movie = await trx('movies').where({ id: data.movieId }).first('id', 'duration_minutes');
    // All scheduling writers serialize on the room before checking overlaps.
    const room = await trx('rooms')
      .where({ id: data.roomId })
      .forUpdate()
      .first('id', 'cinema_id', 'format', 'is_active');
    if (!movie) {
      throw new AppError(404, 'MOVIE_NOT_FOUND', 'Không tìm thấy phim yêu cầu');
    }
    if (!room || !room.is_active) {
      throw new AppError(404, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng chiếu khả dụng');
    }
    if (room.cinema_id !== data.cinemaId) {
      throw new AppError(400, 'ROOM_CINEMA_MISMATCH', 'Phòng chiếu không thuộc cụm rạp đã chọn');
    }
    if (data.format && data.format !== room.format) {
      throw new AppError(422, 'ROOM_FORMAT_MISMATCH', 'Định dạng không phù hợp với phòng chiếu.');
    }

    const startsAt = new Date(data.startsAt);
    assertFutureStart(startsAt);
    const endsAt = data.endsAt
      ? new Date(data.endsAt)
      : new Date(startsAt.getTime() + movie.duration_minutes * 60_000);
    if (endsAt <= startsAt) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Thời gian kết thúc phải sau thời gian bắt đầu');
    }

    const overlapping = await trx('showtimes')
      .where({ room_id: data.roomId })
      .whereNot('status', 'cancelled')
      .where('starts_at', '<', endsAt)
      .where('ends_at', '>', startsAt)
      .first('id');
    if (overlapping) {
      throw new AppError(409, 'SHOWTIME_OVERLAP', 'Phòng chiếu đã có suất chiếu trùng khung giờ này');
    }

    const [created] = await trx('showtimes').insert({
      movie_id: data.movieId,
      cinema_id: data.cinemaId,
      room_id: data.roomId,
      format: data.format ?? room.format,
      starts_at: startsAt,
      ends_at: endsAt,
      base_price_vnd: data.basePriceVnd,
      status: data.status ?? 'on_sale',
    }).returning('id');
    return created.id;
  });
  return getShowtimeById(id);
}

export async function updateShowtime(showtimeId, data) {
  if (!isUuid(showtimeId)) {
    throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu yêu cầu');
  }
  const initial = await db('showtimes').where({ id: showtimeId }).first('room_id');
  if (!initial) {
    throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu yêu cầu');
  }

  await db.transaction(async (trx) => {
    await trx('rooms').where({ id: initial.room_id }).forUpdate().first('id');
    const existing = await trx('showtimes').where({ id: showtimeId }).forUpdate().first();
    if (!existing) {
      throw new AppError(404, 'SHOWTIME_NOT_FOUND', 'Không tìm thấy suất chiếu yêu cầu');
    }
    if (data.status && data.status !== existing.status && !showtimeLifecycle[existing.status]?.includes(data.status)) {
      throw new AppError(409, 'INVALID_SHOWTIME_TRANSITION', 'Trạng thái suất chiếu đã thay đổi hoặc bước chuyển không hợp lệ. Hãy tải lại danh sách.');
    }
    const editingSchedule = data.startsAt !== undefined || data.endsAt !== undefined || data.basePriceVnd !== undefined;
    if (editingSchedule && existing.status !== 'on_sale') {
      throw new AppError(409, 'SHOWTIME_STARTED', 'Chỉ được sửa lịch và giá khi suất chiếu đang mở bán.');
    }

    const nextStartsAt = data.startsAt ? new Date(data.startsAt) : new Date(existing.starts_at);
    if (data.startsAt !== undefined) assertFutureStart(nextStartsAt);
    if (data.status === 'started' && existing.status !== 'started' && showtimeOpensAt(nextStartsAt) > new Date()) {
      throw new AppError(409, 'SHOWTIME_TOO_EARLY', 'Chỉ bắt đầu được suất chiếu trong vòng 60 phút trước giờ chiếu.');
    }
    const nextEndsAt = data.endsAt ? new Date(data.endsAt) : new Date(existing.ends_at);
    if (nextEndsAt <= nextStartsAt) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Thời gian kết thúc phải sau thời gian bắt đầu');
    }
    if (data.startsAt !== undefined || data.endsAt !== undefined) {
      const overlapping = await trx('showtimes')
        .where({ room_id: existing.room_id })
        .whereNot('id', showtimeId)
        .whereNot('status', 'cancelled')
        .where('starts_at', '<', nextEndsAt)
        .where('ends_at', '>', nextStartsAt)
        .first('id');
      if (overlapping) {
        throw new AppError(409, 'SHOWTIME_OVERLAP', 'Phòng chiếu đã có suất chiếu trùng khung giờ này');
      }
    }
    const updates = { updated_at: new Date() };
    if (data.startsAt !== undefined) updates.starts_at = nextStartsAt;
    if (data.endsAt !== undefined) updates.ends_at = nextEndsAt;
    if (data.basePriceVnd !== undefined) updates.base_price_vnd = data.basePriceVnd;
    if (data.status !== undefined) updates.status = data.status;
    await trx('showtimes').where({ id: showtimeId }).update(updates);
  });
  // Refunding every ticket can take a while, so the manager does not wait for it.
  if (data.status === 'cancelled') void cancelBookingsOfShowtime(showtimeId);
  return getShowtimeById(showtimeId);
}
