import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest, USE_MOCK } from './client';
import mockMovies from './__mocks__/movies.json';

function filterMockMovies({ status, q } = {}) {
  let items = [...mockMovies];

  if (status) {
    items = items.filter((m) => m.status === status);
  }

  if (q && q.trim()) {
    const keyword = q.trim().toLowerCase();
    items = items.filter(
      (m) =>
        m.title.toLowerCase().includes(keyword) ||
        m.director.toLowerCase().includes(keyword) ||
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
    if (filters.status) params.set('status', filters.status);
    if (filters.q) params.set('q', filters.q);
    const qs = params.toString();
    const res = await apiRequest(`/movies${qs ? `?${qs}` : ''}`);
    return res?.data ?? res;
  } catch (err) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false') {
      return filterMockMovies(filters);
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
    return (res?.data ?? res).slice(0, limit);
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
