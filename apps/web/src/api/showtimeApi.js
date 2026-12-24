import { queryOptions, useQuery } from '@tanstack/react-query';
import { getDateKeyVN, getTimeSlotVN } from '@/lib/utils';
import { apiRequest, ApiError, USE_MOCK } from './client';
import mockCinemas from './__mocks__/cinemas.json';
import mockMovies from './__mocks__/movies.json';
import mockSeatsData from './__mocks__/seats.json';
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

function normalizeSeat(seat) {
  if (!seat) return null;
  const rawStatus = seat.status || 'available';
  const status = rawStatus === 'booked' ? 'sold' : rawStatus;

  return {
    id: seat.id,
    rowLabel: seat.rowLabel ?? seat.row_label,
    seatNumber: seat.seatNumber ?? seat.seat_number,
    seatCode: seat.seatCode ?? seat.seat_code,
    seatType: seat.seatType ?? seat.seat_type ?? 'standard',
    blockIndex: seat.blockIndex ?? seat.block_index ?? 0,
    status,
    isHeldByMe: Boolean(seat.isHeldByMe ?? seat.is_held_by_me ?? false),
    priceVnd: seat.priceVnd ?? seat.price_vnd ?? 95000,
  };
}

function buildMockShowtimeDetail(showtimeId) {
  const found = mockShowtimes.find((s) => s.id === showtimeId);
  if (!found) {
    throw new ApiError('Không tìm thấy suất chiếu yêu cầu.', 404, 'SHOWTIME_NOT_FOUND');
  }
  const st = normalizeShowtime(found);
  const movie = mockMovies.find((m) => m.id === st.movieId) || null;
  const cinema = mockCinemas.find((c) => c.id === st.cinemaId) || null;

  return {
    ...st,
    movieTitle: movie?.title || 'Phim chiếu rạp',
    moviePosterUrl: movie?.posterUrl || null,
    movieDurationMinutes: movie?.durationMinutes || null,
    movieAgeRating: movie?.ageRating || null,
    cinemaAddress: cinema?.address || '',
  };
}

function buildMockShowtimeSeats(showtimeId) {
  const showtime = buildMockShowtimeDetail(showtimeId);
  const multiplier = showtime.format === 'IMAX' ? 1.5 : showtime.format === '3D' ? 1.15 : 1;

  const seats = mockSeatsData.seats.map((seat) => {
    const normalized = normalizeSeat(seat);
    const adjustedPrice = Math.round((normalized.priceVnd * multiplier) / 5000) * 5000;
    return {
      ...normalized,
      priceVnd: adjustedPrice,
    };
  });

  return {
    showtimeId: showtime.id,
    roomName: showtime.roomName || mockSeatsData.roomName,
    aisleAfterCols: mockSeatsData.aisleAfterCols,
    seats,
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

export async function getShowtimeById(showtimeId) {
  if (USE_MOCK) {
    return buildMockShowtimeDetail(showtimeId);
  }

  try {
    const res = await apiRequest(`/showtimes/${encodeURIComponent(showtimeId)}`);
    return normalizeShowtime(res?.data ?? res);
  } catch (err) {
    if (
      err?.status !== 404 &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return buildMockShowtimeDetail(showtimeId);
    }
    throw err;
  }
}

export async function getShowtimeSeats(showtimeId, holdToken) {
  if (USE_MOCK) {
    return buildMockShowtimeSeats(showtimeId);
  }

  try {
    const params = new URLSearchParams();
    if (holdToken) params.set('holdToken', holdToken);
    const qs = params.toString();
    const res = await apiRequest(
      `/showtimes/${encodeURIComponent(showtimeId)}/seats${qs ? `?${qs}` : ''}`
    );
    const data = res?.data ?? res;
    const rawSeats = Array.isArray(data) ? data : data?.seats || [];
    return {
      showtimeId,
      roomName: data?.roomName ?? data?.room_name ?? '',
      aisleAfterCols: data?.aisleAfterCols ?? data?.aisle_after_cols ?? null,
      seats: rawSeats.map(normalizeSeat),
    };
  } catch (err) {
    if (
      err?.status !== 404 &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return buildMockShowtimeSeats(showtimeId);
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

export function showtimesQueryOptions(filters = {}, options = {}) {
  return queryOptions({
    queryKey: ['showtimes', filters],
    queryFn: () => getShowtimes(filters),
    staleTime: 60 * 1000,
    ...options,
  });
}

export function useShowtimes(filters = {}, options = {}) {
  return useQuery(showtimesQueryOptions(filters, options));
}

export function showtimeQueryOptions(showtimeId) {
  return queryOptions({
    queryKey: ['showtime', showtimeId],
    queryFn: () => getShowtimeById(showtimeId),
    enabled: Boolean(showtimeId),
  });
}

export function useShowtime(showtimeId) {
  return useQuery(showtimeQueryOptions(showtimeId));
}

export function showtimeSeatsQueryOptions(showtimeId, holdToken = null) {
  return queryOptions({
    queryKey: ['showtime-seats', showtimeId, holdToken],
    queryFn: () => getShowtimeSeats(showtimeId, holdToken),
    enabled: Boolean(showtimeId),
    staleTime: 0,
  });
}

export function useShowtimeSeats(showtimeId, options = {}) {
  const { holdToken = null, enabled = true, refetchInterval = false } = options;
  return useQuery({
    ...showtimeSeatsQueryOptions(showtimeId, holdToken),
    enabled: Boolean(showtimeId) && enabled,
    refetchInterval,
  });
}
