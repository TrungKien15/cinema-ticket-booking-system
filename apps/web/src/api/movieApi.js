import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest, ApiError, USE_MOCK } from './client';
import mockMovies from './__mocks__/movies.json';

const SEEDED_POSTER_BY_SLUG = {
  mai: 'https://upload.wikimedia.org/wikipedia/en/3/36/Mai_2024_poster.jpg',
  'dune-hanh-tinh-cat-phan-hai': 'https://upload.wikimedia.org/wikipedia/en/5/52/Dune_Part_Two_poster.jpeg',
  'nhung-manh-ghep-cam-xuc-2': 'https://upload.wikimedia.org/wikipedia/en/f/f7/Inside_Out_2_poster.jpg',
  'dao-pho-va-piano': 'https://upload.wikimedia.org/wikipedia/vi/2/29/%C3%81p_ph%C3%ADch_%C4%90%C3%A0o%2C_ph%E1%BB%9F_v%C3%A0_piano.jpg',
};

function resolvePosterUrl(movie) {
  const raw = movie.posterUrl ?? movie.poster_url ?? '';
  const seededPoster = SEEDED_POSTER_BY_SLUG[movie.slug];
  if (!raw || raw.startsWith('https://placehold.co/') || (seededPoster && raw.startsWith('/posters/'))) {
    return seededPoster || raw || '/posters/dia-dao.svg';
  }
  return raw;
}

function normalizeMovie(movie) {
  if (!movie) return null;
  const rawCast = movie.cast;
  const cast = Array.isArray(rawCast)
    ? rawCast
    : typeof rawCast === 'string'
      ? rawCast
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const status = movie.status === 'coming_soon' ? 'upcoming' : movie.status;

  return {
    ...movie,
    status,
    cast,
    durationMinutes: movie.durationMinutes ?? movie.duration_minutes,
    ageRating: movie.ageRating ?? movie.age_rating,
    releaseDate: movie.releaseDate ?? movie.release_date,
    posterUrl: resolvePosterUrl(movie),
    trailerUrl: movie.trailerUrl ?? movie.trailer_url,
    synopsis: movie.synopsis ?? movie.description ?? '',
    genres: movie.genres ?? [],
    formats: movie.formats ?? ['2D'],
    basePrice: movie.basePrice ?? movie.base_price_vnd ?? 95000,
  };
}

function filterMockMovies({ status, q } = {}) {
  let items = mockMovies.map(normalizeMovie);

  if (status && status !== 'all') {
    const normalizedStatus = status === 'coming_soon' ? 'upcoming' : status;
    items = items.filter((m) => m.status === normalizedStatus);
  }

  if (q && q.trim()) {
    const keyword = q.trim().toLowerCase();
    items = items.filter(
      (m) =>
        m.title.toLowerCase().includes(keyword) ||
        (m.director || '').toLowerCase().includes(keyword) ||
        m.cast.some((actor) => actor.toLowerCase().includes(keyword)) ||
        m.genres.some((genre) => genre.toLowerCase().includes(keyword))
    );
  }

  return items;
}

export async function getMovies(filters = {}) {
  if (USE_MOCK) {
    return filterMockMovies(filters);
  }

  try {
    const params = new URLSearchParams();
    if (filters.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters.q) params.set('q', filters.q);
    const qs = params.toString();
    const res = await apiRequest(`/movies${qs ? `?${qs}` : ''}`);
    const list = res?.data ?? res;
    return Array.isArray(list) ? list.map(normalizeMovie) : [];
  } catch (err) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false') {
      return filterMockMovies(filters);
    }
    throw err;
  }
}

export async function getMovieById(movieId) {
  if (USE_MOCK) {
    const found = mockMovies.find((m) => m.id === movieId || m.slug === movieId);
    if (!found) {
      throw new ApiError('Không tìm thấy phim yêu cầu.', 404, 'MOVIE_NOT_FOUND');
    }
    return normalizeMovie(found);
  }

  try {
    const res = await apiRequest(`/movies/${encodeURIComponent(movieId)}`);
    return normalizeMovie(res?.data ?? res);
  } catch (err) {
    if (
      err?.status !== 404 &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      const found = mockMovies.find((m) => m.id === movieId || m.slug === movieId);
      if (found) return normalizeMovie(found);
    }
    throw err;
  }
}

export async function searchMovies(query, limit = 6) {
  const trimmed = (query || '').trim();
  if (trimmed.length < 2) {
    return [];
  }

  if (USE_MOCK) {
    return filterMockMovies({ q: trimmed }).slice(0, limit);
  }

  try {
    const params = new URLSearchParams({ q: trimmed, limit: String(limit) });
    const res = await apiRequest(`/movies/search?${params.toString()}`);
    const list = res?.data ?? res;
    return (Array.isArray(list) ? list : []).slice(0, limit).map(normalizeMovie);
  } catch (err) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false') {
      return filterMockMovies({ q: trimmed }).slice(0, limit);
    }
    throw err;
  }
}

export function moviesQueryOptions(filters = {}) {
  return queryOptions({
    queryKey: ['movies', filters],
    queryFn: () => getMovies(filters),
  });
}

export function useMovies(filters = {}) {
  return useQuery(moviesQueryOptions(filters));
}

export function movieQueryOptions(movieId) {
  return queryOptions({
    queryKey: ['movies', 'detail', movieId],
    queryFn: () => getMovieById(movieId),
    enabled: Boolean(movieId),
  });
}

export function useMovie(movieId) {
  return useQuery(movieQueryOptions(movieId));
}

export function searchMoviesQueryOptions(query) {
  const normalized = (query || '').trim();
  return queryOptions({
    queryKey: ['movies', 'search', normalized],
    queryFn: () => searchMovies(normalized),
    enabled: normalized.length >= 2,
    staleTime: 30 * 1000,
  });
}

export function useSearchMovies(query) {
  return useQuery(searchMoviesQueryOptions(query));
}
