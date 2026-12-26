import { z } from 'zod';
import { SEAT_TYPES_LIST, adminContextSchema, adminGenreSchema, managedCinemaSchema } from '@cinema/shared';
import { apiRequest } from '@/api/client';

export async function readAdminContext(accessToken, signal) {
  const result = await apiRequest('/admin/context', {
    headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store', signal,
  });
  return adminContextSchema.parse(result?.success === true ? result.data : null);
}

export async function readAdminCinema(cinemaId, accessToken, signal) {
  const result = await apiRequest(`/admin/cinemas/${encodeURIComponent(cinemaId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store', signal,
  });
  return managedCinemaSchema.parse(result?.success === true ? result.data : null);
}

const genresSchema = z.array(z.object({ id: z.uuid(), name: z.string() }));

export async function readGenres(signal) {
  const result = await apiRequest('/genres', { signal });
  return genresSchema.parse(result?.success === true ? result.data : null);
}

export async function createGenre(values, accessToken) {
  const result = await apiRequest('/admin/genres', { method: 'POST', accessToken, body: values });
  return adminGenreSchema.parse(result?.success === true ? result.data : null);
}

const cinemaDetailSchema = managedCinemaSchema.extend({ phone: z.string().nullish() });

/** Reads a cinema with its phone number, which the admin endpoints leave out. */
export async function readCinemaDetail(cinemaId, signal) {
  const result = await apiRequest(`/cinemas/${encodeURIComponent(cinemaId)}`, { cache: 'no-store', signal });
  return cinemaDetailSchema.parse(result?.success === true ? result.data : null);
}

/** Creates a cinema, or updates the one with `id`. */
export async function saveCinema(values, accessToken, id) {
  const result = await apiRequest(`/cinemas${id ? `/${encodeURIComponent(id)}` : ''}`, {
    method: id ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: values,
  }).catch((failure) => {
    // The API names the clash after the URL slug derived from the cinema name.
    if (failure.status === 409) failure.message = 'Đã có cụm rạp trùng tên. Vui lòng chọn tên khác.';
    throw failure;
  });
  return managedCinemaSchema.parse(result?.success === true ? result.data : null);
}

const roomSeatsSchema = z.object({
  room: z.object({
    id: z.uuid(), cinemaId: z.uuid(), name: z.string(), format: z.string(),
    totalRows: z.number().int(), totalCols: z.number().int(), isActive: z.boolean(),
  }),
  seats: z.array(z.object({
    seatCode: z.string(), rowLabel: z.string(), seatNumber: z.number().int(),
    seatType: z.enum(SEAT_TYPES_LIST), isActive: z.boolean(),
  })),
});

export async function readRoomSeats(roomId, signal) {
  const result = await apiRequest(`/rooms/${encodeURIComponent(roomId)}/seats`, { cache: 'no-store', signal });
  return roomSeatsSchema.parse(result?.success === true ? result.data : null);
}

// seatLayoutUpdateSchema accepts at most 500 seats per request.
const SEAT_BATCH = 500;

/** Saves changed seats, splitting large edits into batches the API accepts. */
export async function saveRoomSeats(roomId, seats, accessToken) {
  let result = null;
  for (let start = 0; start < seats.length; start += SEAT_BATCH) {
    result = await apiRequest(`/rooms/${encodeURIComponent(roomId)}/seats`, {
      method: 'PUT', headers: { Authorization: `Bearer ${accessToken}` },
      body: { seats: seats.slice(start, start + SEAT_BATCH) },
    });
  }
  return roomSeatsSchema.parse(result?.success === true ? result.data : null);
}
