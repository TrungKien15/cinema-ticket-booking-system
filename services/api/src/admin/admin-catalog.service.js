import { db } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { buildPaginationMeta, isUuid } from '../catalog/seat-layout.js';
import { createRoom } from '../catalog/cinemas.service.js';
import { createMovie, listMovies, updateMovie } from '../catalog/movies.service.js';

const roomColumns = { id: 'r.id', name: 'r.name', cinemaId: 'r.cinema_id', cinemaName: 'c.name', format: 'r.format', totalRows: 'r.total_rows', totalCols: 'r.total_cols', isActive: 'r.is_active' };
const priceColumns = { id: 'id', name: 'name', format: 'format', seatType: 'seat_type', dayType: 'day_type', priceVnd: 'price_vnd', isActive: 'is_active' };
const comboColumns = { id: 'id', name: 'name', description: 'description', priceVnd: 'price_vnd', imageUrl: 'image_url', isActive: 'is_active' };

function scopeCinema(user, cinemaId) {
  if (!isUuid(cinemaId) || (user.role === 'manager' && user.cinemaId !== cinemaId)) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy rạp trong phạm vi quản lý.');
  }
}

export async function listAdminCatalog(resource, user, query) {
  if (resource === 'movies') {
    if (!['all', 'coming_soon', 'now_showing', 'ended'].includes(query.status)) throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái phim không hợp lệ.');
    return listMovies({ ...query, sortBy: 'title', sortOrder: 'asc' });
  }
  if (!['all', 'active', 'inactive'].includes(query.status)) throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái không hợp lệ.');
  const rooms = resource === 'rooms';
  const combos = resource === 'combos';
  const base = rooms
    ? db('rooms as r').join('cinemas as c', 'c.id', 'r.cinema_id')
    : db(combos ? 'concessions' : 'pricing_rules');
  const prefix = rooms ? 'r.' : '';
  if (rooms) {
    const cinemaId = user.role === 'manager' ? user.cinemaId : query.cinemaId;
    if (query.cinemaId) scopeCinema(user, query.cinemaId);
    if (cinemaId) base.where('r.cinema_id', cinemaId);
  }
  if (query.q) base.where(`${prefix}name`, 'ilike', `%${query.q}%`);
  if (query.status !== 'all') base.where(`${prefix}is_active`, query.status === 'active');
  if (!combos && query.format !== 'all') base.where(`${prefix}format`, query.format);
  const count = await base.clone().count({ total: `${prefix}id` }).first();
  const selectColumns = rooms ? roomColumns : combos ? comboColumns : priceColumns;
  const items = await base.select(selectColumns).orderBy(`${prefix}name`).orderBy(`${prefix}id`)
    .limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  return { items, meta: buildPaginationMeta(query.page, query.pageSize, count?.total) };
}

export async function saveAdminCatalog(resource, user, id, data) {
  if (id && !isUuid(id)) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy dữ liệu.');
  if (resource !== 'rooms' && user.role !== 'admin') throw new AppError(403, 'FORBIDDEN', 'Chỉ Admin được sửa danh mục dùng chung.');
  try {
    if (resource === 'movies') return id ? await updateMovie(id, data) : await createMovie(data);
    if (resource === 'combos') {
      const values = {};
      if (data.name !== undefined) values.name = data.name;
      if (data.description !== undefined) values.description = data.description || null;
      if (data.priceVnd !== undefined) values.price_vnd = data.priceVnd;
      if (data.imageUrl !== undefined) values.image_url = data.imageUrl || null;
      if (data.isActive !== undefined) values.is_active = data.isActive;
      const query = id
        ? db('concessions').where({ id }).update({ ...values, updated_at: new Date() })
        : db('concessions').insert(values);
      const [saved] = await query.returning('id');
      if (!saved) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy combo bắp nước.');
      return { id: saved.id };
    }
    if (resource === 'pricing') {
      const values = { name: data.name, format: data.format, seat_type: data.seatType, day_type: data.dayType, price_vnd: data.priceVnd, is_active: data.isActive };
      const query = id ? db('pricing_rules').where({ id }).update({ ...values, updated_at: new Date() }) : db('pricing_rules').insert(values);
      const [saved] = await query.returning('id');
      if (!saved) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bảng giá.');
      return { id: saved.id };
    }
    if (!id) {
      scopeCinema(user, data.cinemaId);
      return await createRoom(data.cinemaId, data);
    }
    return await db.transaction(async (trx) => {
      const room = await trx('rooms').where({ id }).forUpdate().first();
      if (!room) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy phòng chiếu.');
      scopeCinema(user, room.cinema_id);
      if (data.format && data.format !== room.format && await trx('showtimes').where({ room_id: id }).first('id')) {
        throw new AppError(409, 'ROOM_IN_USE', 'Phòng đã có suất chiếu. Hãy giữ định dạng hiện tại.');
      }
      const updates = { updated_at: new Date() };
      if (data.name !== undefined) updates.name = data.name;
      if (data.format !== undefined) updates.format = data.format;
      if (data.isActive !== undefined) updates.is_active = data.isActive;
      await trx('rooms').where({ id }).update(updates);
      return { id };
    });
  } catch (error) {
    if (error.code === '23505') throw new AppError(409, 'DUPLICATE_CATALOG', 'Dữ liệu đã tồn tại. Kiểm tra tên phòng, tên phim hoặc tổ hợp định dạng, loại ghế và loại ngày.');
    throw error;
  }
}

export async function assignMovieGenres(movieId, genreIds) {
  if (!isUuid(movieId)) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy phim yêu cầu.');
  }

  const uniqueGenreIds = [...new Set(genreIds)];

  return db.transaction(async (trx) => {
    const movie = await trx('movies').where({ id: movieId }).first('id');
    if (!movie) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy phim yêu cầu.');
    }

    if (uniqueGenreIds.length > 0) {
      const existingGenres = await trx('genres').whereIn('id', uniqueGenreIds).select('id');
      if (existingGenres.length !== uniqueGenreIds.length) {
        throw new AppError(422, 'INVALID_GENRES', 'Một hoặc nhiều thể loại không tồn tại.');
      }
    }

    await trx('movie_genres').where({ movie_id: movieId }).del();
    if (uniqueGenreIds.length > 0) {
      await trx('movie_genres').insert(
        uniqueGenreIds.map((genreId) => ({ movie_id: movieId, genre_id: genreId }))
      );
    }

    return { id: movieId, genreIds: uniqueGenreIds };
  });
}
