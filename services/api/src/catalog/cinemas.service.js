import { db } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { buildPaginationMeta, buildRoomSeats, isUuid, slugify } from './seat-layout.js';

function mapCinemaRow(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    address: row.address,
    city: row.city,
    phone: row.phone ?? null,
    isActive: row.is_active,
  };
}

function mapRoomRow(row) {
  return {
    id: row.id,
    cinemaId: row.cinema_id,
    name: row.name,
    format: row.format,
    totalRows: row.total_rows,
    totalCols: row.total_cols,
    isActive: row.is_active,
  };
}

function mapSeatRow(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    rowLabel: row.row_label,
    seatNumber: row.seat_number,
    seatCode: row.seat_code,
    seatType: row.seat_type,
    isActive: row.is_active,
  };
}

export async function listCinemas({ page = 1, pageSize = 20, city, includeInactive = false }) {
  const baseQuery = db('cinemas');
  if (!includeInactive) {
    baseQuery.where('is_active', true);
  }
  if (city) {
    baseQuery.where('city', 'ilike', `%${city}%`);
  }

  const countResult = await baseQuery.clone().count({ total: 'id' }).first();
  const rows = await baseQuery
    .clone()
    .orderBy('name', 'asc')
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .select('id', 'name', 'slug', 'address', 'city', 'phone', 'is_active');

  return {
    items: rows.map(mapCinemaRow),
    meta: buildPaginationMeta(page, pageSize, countResult?.total),
  };
}

export async function getCinemaById(cinemaId) {
  if (!isUuid(cinemaId)) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }

  const cinema = await db('cinemas')
    .where({ id: cinemaId })
    .first('id', 'name', 'slug', 'address', 'city', 'phone', 'is_active');
  if (!cinema) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }

  const rooms = await db('rooms')
    .where({ cinema_id: cinemaId })
    .orderBy('name', 'asc')
    .select('id', 'cinema_id', 'name', 'format', 'total_rows', 'total_cols', 'is_active');

  return {
    ...mapCinemaRow(cinema),
    rooms: rooms.map(mapRoomRow),
  };
}

export async function createCinema(data) {
  const slug = data.slug || slugify(data.name);
  const existing = await db('cinemas').where({ slug }).first('id');
  if (existing) {
    throw new AppError(409, 'CINEMA_EXISTS', 'Slug cụm rạp đã tồn tại');
  }

  const [created] = await db('cinemas')
    .insert({
      name: data.name,
      slug,
      address: data.address,
      city: data.city,
      phone: data.phone ?? null,
      is_active: data.isActive ?? true,
    })
    .returning(['id', 'name', 'slug', 'address', 'city', 'phone', 'is_active']);

  return mapCinemaRow(created);
}

export async function updateCinema(cinemaId, data) {
  if (!isUuid(cinemaId)) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }

  const updates = {};
  if (data.name !== undefined) updates.name = data.name;
  if (data.slug !== undefined) updates.slug = data.slug;
  if (data.address !== undefined) updates.address = data.address;
  if (data.city !== undefined) updates.city = data.city;
  if (data.phone !== undefined) updates.phone = data.phone;
  if (data.isActive !== undefined) updates.is_active = data.isActive;
  updates.updated_at = new Date();

  const [updated] = await db('cinemas')
    .where({ id: cinemaId })
    .update(updates)
    .returning(['id', 'name', 'slug', 'address', 'city', 'phone', 'is_active']);

  if (!updated) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }
  return mapCinemaRow(updated);
}

export async function listRoomsByCinema(cinemaId) {
  if (!isUuid(cinemaId)) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }
  const cinema = await db('cinemas').where({ id: cinemaId }).first('id');
  if (!cinema) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }

  const rows = await db('rooms')
    .where({ cinema_id: cinemaId })
    .orderBy('name', 'asc')
    .select('id', 'cinema_id', 'name', 'format', 'total_rows', 'total_cols', 'is_active');

  return rows.map(mapRoomRow);
}

export async function createRoom(cinemaId, data) {
  if (!isUuid(cinemaId)) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }

  const cinema = await db('cinemas').where({ id: cinemaId }).first('id');
  if (!cinema) {
    throw new AppError(404, 'CINEMA_NOT_FOUND', 'Không tìm thấy cụm rạp yêu cầu');
  }

  const duplicate = await db('rooms').where({ cinema_id: cinemaId, name: data.name }).first('id');
  if (duplicate) {
    throw new AppError(409, 'ROOM_EXISTS', 'Tên phòng chiếu đã tồn tại trong cụm rạp này');
  }

  return db.transaction(async (trx) => {
    const [room] = await trx('rooms')
      .insert({
        cinema_id: cinemaId,
        name: data.name,
        format: data.format,
        total_rows: data.totalRows,
        total_cols: data.totalCols,
        is_active: data.isActive ?? true,
      })
      .returning(['id', 'cinema_id', 'name', 'format', 'total_rows', 'total_cols', 'is_active']);

    const seats = buildRoomSeats(room.id, data.totalRows, data.totalCols);
    if (seats.length > 0) {
      await trx('seats').insert(seats);
    }

    return {
      ...mapRoomRow(room),
      seatCount: seats.length,
    };
  });
}

export async function getRoomSeats(roomId) {
  if (!isUuid(roomId)) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng chiếu yêu cầu');
  }

  const room = await db('rooms')
    .where({ id: roomId })
    .first('id', 'cinema_id', 'name', 'format', 'total_rows', 'total_cols', 'is_active');
  if (!room) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng chiếu yêu cầu');
  }

  const seats = await db('seats')
    .where({ room_id: roomId })
    .orderBy([
      { column: 'row_label', order: 'asc' },
      { column: 'seat_number', order: 'asc' },
    ])
    .select('id', 'room_id', 'row_label', 'seat_number', 'seat_code', 'seat_type', 'is_active');

  return {
    room: mapRoomRow(room),
    seats: seats.map(mapSeatRow),
  };
}

export async function updateRoomSeats(roomId, seatUpdates) {
  if (!isUuid(roomId)) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng chiếu yêu cầu');
  }

  const room = await db('rooms').where({ id: roomId }).first('id');
  if (!room) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng chiếu yêu cầu');
  }

  await db.transaction(async (trx) => {
    const now = new Date();
    for (const item of seatUpdates) {
      await trx('seats')
        .where({ room_id: roomId, seat_code: item.seatCode })
        .update({
          seat_type: item.seatType,
          is_active: item.isActive,
          updated_at: now,
        });
    }
  });

  return getRoomSeats(roomId);
}
