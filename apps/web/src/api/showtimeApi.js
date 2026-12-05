import { queryOptions, useQuery } from '@tanstack/react-query';
import { getDateKeyVN, getTimeSlotVN } from '@/lib/utils';
import { apiRequest, USE_MOCK } from './client';
import mockCinemas from './__mocks__/cinemas.json';
import mockShowtimes from './__mocks__/showtimes.json';

function normalizeShowtime(item) {
  if (!item) return null;
  return {
    ...item,
    movieId: item.movieId ?? item.movie_id,
    cinemaId: item.cinemaId ?? item.cinema_id,
    cinemaName: item.cinemaName ?? item.cinema_name,
    roomId: item.roomId ?? item.room_id,
    roomName: item.roomName ?? item.room_name,
    startsAt: item.startsAt ?? item.starts_at,
    endsAt: item.endsAt ?? item.ends_at,
    basePriceVnd: item.basePriceVnd ?? item.base_price_vnd ?? 95000,
    availableSeats: item.availableSeats ?? item.available_seats ?? 0,
    totalSeats: item.totalSeats ?? item.total_seats ?? 0,
  };
}

function filterMockShowtimes({ movieId, cinemaId, date, format, slot } = {}) {
  let items = mockShowtimes.map(normalizeShowtime).filter((s) => s.status === 'on_sale');

  if (movieId) {
    items = items.filter((s) => s.movieId === movieId);
  }
  if (cinemaId && cinemaId !== 'all') {
    items = items.filter((s) => s.cinemaId === cinemaId);
  }
  if (date && date !== 'all') {
    items = items.filter((s) => getDateKeyVN(s.startsAt) === date);
  }
  if (format && format !== 'all') {
    items = items.filter((s) => s.format === format);
  }
  if (slot && slot !== 'all') {
    items = items.filter((s) => getTimeSlotVN(s.startsAt) === slot);
  }

  return items.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
}

export async function getCinemas() {
  if (USE_MOCK) {
    return mockCinemas;
  }

  try {
    const res = await apiRequest('/cinemas');
    return res?.data ?? res;
  } catch (err) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false') {
      return mockCinemas;
    }
    throw err;
  }
}

export async function getShowtimes(filters = {}) {
  if (USE_MOCK) {
    return filterMockShowtimes(filters);
  }

  try {
    const params = new URLSearchParams();
    if (filters.movieId) params.set('movieId', filters.movieId);
    if (filters.cinemaId && filters.cinemaId !== 'all') params.set('cinemaId', filters.cinemaId);
    if (filters.date && filters.date !== 'all') params.set('date', filters.date);
    if (filters.format && filters.format !== 'all') params.set('format', filters.format);
    if (filters.slot && filters.slot !== 'all') params.set('slot', filters.slot);
    const qs = params.toString();
    const res = await apiRequest(`/showtimes${qs ? `?${qs}` : ''}`);
    const list = res?.data ?? res;
    return Array.isArray(list) ? list.map(normalizeShowtime) : [];
  } catch (err) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false') {
      return filterMockShowtimes(filters);
    }
    throw err;
  }
}

export function cinemasQueryOptions() {
  return queryOptions({
    queryKey: ['cinemas'],
    queryFn: getCinemas,
    staleTime: 10 * 60 * 1000,
  });
}

export function useCinemas() {
  return useQuery(cinemasQueryOptions());
}

export function showtimesQueryOptions(filters = {}) {
  return queryOptions({
    queryKey: ['showtimes', filters],
    queryFn: () => getShowtimes(filters),
    staleTime: 60 * 1000,
  });
}

export function useShowtimes(filters = {}) {
  return useQuery(showtimesQueryOptions(filters));
}
