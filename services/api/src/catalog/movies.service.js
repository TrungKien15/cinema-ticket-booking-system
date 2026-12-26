import { db } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { getLowestPrices } from './pricing.js';
import { buildPaginationMeta, isUuid, slugify } from './seat-layout.js';

const ALLOWED_SORT_COLUMNS = {
  release_date: 'release_date',
  title: 'title',
  created_at: 'created_at',
};

const MOVIE_COLUMNS = [
  'id',
  'title',
  'slug',
  'description',
  'duration_minutes',
  'release_date',
  'age_rating',
  'poster_url',
  'trailer_url',
  'director',
  'cast',
  'status',
  'created_at',
];

function formatDateOnly(value) {
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

function mapMovieRow(row, genres = [], formats = [], minPriceVnd = null) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description ?? '',
    durationMinutes: row.duration_minutes,
    releaseDate: formatDateOnly(row.release_date),
    ageRating: row.age_rating,
    posterUrl: row.poster_url ?? null,
    trailerUrl: row.trailer_url ?? null,
    director: row.director ?? null,
    cast: row.cast ?? '',
    status: row.status,
    genres,
    formats: formats.length > 0 ? formats : ['2D'],
    // The cheapest seat among the showtimes on sale; null when there is none.
    minPriceVnd,
  };
}

async function attachMovieRelations(movieRows) {
  if (movieRows.length === 0) return [];
  const movieIds = movieRows.map((m) => m.id);

  const [genreRows, formatRows, upcomingShowtimes] = await Promise.all([
    db('movie_genres as mg')
      .join('genres as g', 'g.id', 'mg.genre_id')
      .whereIn('mg.movie_id', movieIds)
      .select('mg.movie_id', 'g.id', 'g.name', 'g.slug'),
    db('showtimes')
      .whereIn('movie_id', movieIds)
      .where('status', 'on_sale')
      .distinct('movie_id', 'format')
      .select('movie_id', 'format'),
    db('showtimes')
      .whereIn('movie_id', movieIds)
      .where('status', 'on_sale')
      .where('starts_at', '>', db.fn.now())
      .select('id', 'movie_id', 'room_id', 'format', 'starts_at', 'base_price_vnd'),
  ]);

  const lowestPrices = await getLowestPrices(upcomingShowtimes);
  const priceByMovie = new Map();
  for (const row of upcomingShowtimes) {
    const price = lowestPrices.get(row.id);
    if (price !== null && price < (priceByMovie.get(row.movie_id) ?? Infinity)) priceByMovie.set(row.movie_id, price);
  }

  const genresByMovie = new Map();
  for (const row of genreRows) {
    const list = genresByMovie.get(row.movie_id) ?? [];
    list.push(row.name);
    genresByMovie.set(row.movie_id, list);
  }

  const formatsByMovie = new Map();
  for (const row of formatRows) {
    const list = formatsByMovie.get(row.movie_id) ?? [];
    list.push(row.format);
    formatsByMovie.set(row.movie_id, list);
  }

  return movieRows.map((row) =>
    mapMovieRow(row, genresByMovie.get(row.id) ?? [], formatsByMovie.get(row.id) ?? [], priceByMovie.get(row.id))
  );
}

export async function listGenres() {
  return db('genres').orderBy('name', 'asc').select('id', 'name', 'slug');
}

export async function createGenre({ name }) {
  const trimmedName = name.trim();
  const slug = slugify(trimmedName);
  if (!slug) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Tên thể loại không hợp lệ.');
  }

  const existing = await db('genres')
    .whereRaw('LOWER(name) = LOWER(?)', [trimmedName])
    .orWhere({ slug })
    .first('id');
  if (existing) {
    throw new AppError(409, 'GENRE_EXISTS', 'Thể loại này đã tồn tại.');
  }

  try {
    const [created] = await db('genres')
      .insert({ name: trimmedName, slug })
      .returning(['id', 'name', 'slug']);
    return created;
  } catch (err) {
    if (err?.code === '23505') {
      throw new AppError(409, 'GENRE_EXISTS', 'Thể loại này đã tồn tại.');
    }
    throw err;
  }
}

export async function listMovies({
  page = 1,
  pageSize = 20,
  status = 'all',
  q,
  sortBy = 'release_date',
  sortOrder = 'desc',
}) {
  const baseQuery = db('movies');

  if (status && status !== 'all') {
    const dbStatus = status === 'upcoming' ? 'coming_soon' : status;
    baseQuery.where('status', dbStatus);
  }

  if (q && q.trim()) {
    const pattern = `%${q.trim()}%`;
    baseQuery.where((qb) => {
      qb.where('title', 'ilike', pattern)
        .orWhere('director', 'ilike', pattern)
        .orWhere('cast', 'ilike', pattern);
    });
  }

  const safeSortCol = ALLOWED_SORT_COLUMNS[sortBy] || 'release_date';
  const safeSortOrder = sortOrder === 'asc' ? 'asc' : 'desc';

  const countResult = await baseQuery.clone().count({ total: 'id' }).first();
  const rows = await baseQuery
    .clone()
    .orderBy(safeSortCol, safeSortOrder)
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .select(MOVIE_COLUMNS);

  const items = await attachMovieRelations(rows);
  return {
    items,
    meta: buildPaginationMeta(page, pageSize, countResult?.total),
  };
}

export async function searchMovies({ q, limit = 6 }) {
  const pattern = `%${q.trim()}%`;
  const rows = await db('movies')
    .where((qb) => {
      qb.where('title', 'ilike', pattern)
        .orWhere('director', 'ilike', pattern)
        .orWhere('cast', 'ilike', pattern);
    })
    .orderBy('release_date', 'desc')
    .limit(limit)
    .select(MOVIE_COLUMNS);

  return attachMovieRelations(rows);
}

export async function getMovieByIdOrSlug(idOrSlug) {
  const query = db('movies').select(MOVIE_COLUMNS);
  if (isUuid(idOrSlug)) {
    query.where({ id: idOrSlug });
  } else {
    query.where({ slug: idOrSlug });
  }

  const row = await query.first();
  if (!row) {
    throw new AppError(404, 'MOVIE_NOT_FOUND', 'Không tìm thấy phim yêu cầu');
  }

  const [movie] = await attachMovieRelations([row]);
  return movie;
}

export async function createMovie(data) {
  const slug = data.slug || slugify(data.title);
  const existing = await db('movies').where({ slug }).first('id');
  if (existing) {
    throw new AppError(409, 'MOVIE_EXISTS', 'Slug phim đã tồn tại');
  }

  const createdRow = await db.transaction(async (trx) => {
    const [movie] = await trx('movies')
      .insert({
        title: data.title,
        slug,
        description: data.description ?? null,
        duration_minutes: data.durationMinutes,
        release_date: data.releaseDate,
        age_rating: data.ageRating ?? 'P',
        poster_url: data.posterUrl ?? null,
        trailer_url: data.trailerUrl ?? null,
        director: data.director ?? null,
        cast: data.cast ?? null,
        status: data.status ?? 'now_showing',
      })
      .returning(MOVIE_COLUMNS);

    if (data.genreIds && data.genreIds.length > 0) {
      await trx('movie_genres').insert(
        data.genreIds.map((genreId) => ({ movie_id: movie.id, genre_id: genreId }))
      );
    }

    return movie;
  });

  const [movie] = await attachMovieRelations([createdRow]);
  return movie;
}

export async function updateMovie(movieId, data) {
  if (!isUuid(movieId)) {
    throw new AppError(404, 'MOVIE_NOT_FOUND', 'Không tìm thấy phim yêu cầu');
  }

  const updates = {};
  if (data.title !== undefined) updates.title = data.title;
  if (data.slug !== undefined) updates.slug = data.slug;
  if (data.description !== undefined) updates.description = data.description;
  if (data.durationMinutes !== undefined) updates.duration_minutes = data.durationMinutes;
  if (data.releaseDate !== undefined) updates.release_date = data.releaseDate;
  if (data.ageRating !== undefined) updates.age_rating = data.ageRating;
  if (data.posterUrl !== undefined) updates.poster_url = data.posterUrl;
  if (data.trailerUrl !== undefined) updates.trailer_url = data.trailerUrl;
  if (data.director !== undefined) updates.director = data.director;
  if (data.cast !== undefined) updates.cast = data.cast;
  if (data.status !== undefined) updates.status = data.status;
  updates.updated_at = new Date();

  const updatedRow = await db.transaction(async (trx) => {
    const [movie] = await trx('movies')
      .where({ id: movieId })
      .update(updates)
      .returning(MOVIE_COLUMNS);

    if (!movie) {
      throw new AppError(404, 'MOVIE_NOT_FOUND', 'Không tìm thấy phim yêu cầu');
    }

    if (data.genreIds !== undefined) {
      await trx('movie_genres').where({ movie_id: movieId }).del();
      if (data.genreIds.length > 0) {
        await trx('movie_genres').insert(
          data.genreIds.map((genreId) => ({ movie_id: movieId, genre_id: genreId }))
        );
      }
    }

    return movie;
  });

  const [movie] = await attachMovieRelations([updatedRow]);
  return movie;
}
