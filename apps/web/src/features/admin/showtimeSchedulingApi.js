import { z } from 'zod';
import { adminCatalogMetaSchema, adminMovieRowSchema, adminRoomRowSchema, scheduledShowtimeSchema } from '@cinema/shared';
import { apiRequest } from '@/api/client';

async function request(path, accessToken, options = {}) {
  const payload = await apiRequest(`/admin/${path}`, {
    ...options, cache: 'no-store', headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (payload?.success !== true) throw new Error('Invalid scheduling response');
  return payload;
}

export async function readScheduledShowtimes(params, accessToken, signal) {
  const payload = await request(`showtimes?${new URLSearchParams(params)}`, accessToken, { signal });
  return { items: z.array(scheduledShowtimeSchema).parse(payload.data), meta: adminCatalogMetaSchema.parse(payload.meta) };
}

export async function readSchedulingMovies(params, accessToken, signal) {
  const payload = await request(`movies?${new URLSearchParams(params)}`, accessToken, { signal });
  return { items: z.array(adminMovieRowSchema).parse(payload.data), meta: adminCatalogMetaSchema.parse(payload.meta) };
}

export async function readSchedulingRooms(cinemaId, accessToken, signal) {
  const payload = await request(`showtimes/rooms?${new URLSearchParams({ cinemaId })}`, accessToken, { signal });
  return z.array(adminRoomRowSchema.omit({ cinemaName: true })).parse(payload.data);
}

export async function saveScheduledShowtime(values, accessToken, id) {
  const payload = await request(`showtimes${id ? `/${id}` : ''}`, accessToken, {
    method: id ? 'PATCH' : 'POST', body: JSON.stringify(values),
  });
  return scheduledShowtimeSchema.parse(payload.data);
}

export function schedulingError(error) {
  return [400, 403, 404, 409, 422].includes(error.status)
    ? error.message : 'Chưa thể lưu suất chiếu. Vui lòng thử lại.';
}
