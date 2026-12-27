import { expect } from '@playwright/test';
import { ACCOUNTS, API_URL, SEED_PASSWORD } from './env.js';

const tokens = new Map();

/**
 * Signs in through the API and returns a bearer token (for test data setup only). Tokens are
 * reused, since the API allows 20 sign-in, registration and password requests per minute.
 */
export async function apiLogin(request, email) {
  if (tokens.has(email)) return tokens.get(email);
  const response = await request.post(`${API_URL}/auth/login`, { data: { email, password: SEED_PASSWORD } });
  expect(response.ok(), `login ${email}: ${response.status()}`).toBeTruthy();
  tokens.set(email, (await response.json()).data.accessToken);
  return tokens.get(email);
}

async function apiGet(request, path, token) {
  const response = await request.get(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  expect(response.ok(), `GET ${path}: ${response.status()}`).toBeTruthy();
  return (await response.json()).data;
}

/** Formats a Date as the Vietnam wall-clock value a `datetime-local` input expects. */
export function vietnamLocal(date) {
  const vn = new Date(date.getTime() + 7 * 3_600_000);
  return vn.toISOString().slice(0, 16);
}

/**
 * A random future start time on a 5-minute grid. Every run schedules new showtimes in the
 * seeded rooms, so a random slot avoids the overlap check; callers retry on a clash.
 */
export function randomSlot({ minDays = 1, maxDays = 5 } = {}) {
  const day = minDays + Math.floor(Math.random() * (maxDays - minDays + 1));
  const minutesFromEight = Math.floor(Math.random() * ((22 - 8) * 12)) * 5;
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + day);
  // 08:00 in Vietnam is 01:00 UTC.
  start.setUTCHours(1, 0, 0, 0);
  return new Date(start.getTime() + minutesFromEight * 60_000);
}

/**
 * Makes sure there is an on-sale showtime at the manager's cinema for the booking flows,
 * by scheduling one through the API. Returns it with its movie.
 */
export async function createOnSaleShowtime(request) {
  const token = await apiLogin(request, ACCOUNTS.manager);
  const { user } = await apiGet(request, '/admin/context', token);
  const rooms = await apiGet(request, `/admin/showtimes/rooms?cinemaId=${user.cinemaId}`, token);
  const room = rooms.find((item) => item.format === '2D') ?? rooms[0];
  const movies = await apiGet(request, '/movies?status=now_showing&pageSize=50');
  const movie = movies[0];

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await request.post(`${API_URL}/admin/showtimes`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        cinemaId: user.cinemaId, movieId: movie.id, roomId: room.id, format: room.format,
        startsAt: randomSlot().toISOString(), basePriceVnd: 95_000,
      },
    });
    if (response.status() === 409) continue;
    expect(response.ok(), `create showtime: ${response.status()} ${await response.text()}`).toBeTruthy();
    return { showtime: (await response.json()).data, movie, room };
  }
  throw new Error('Could not find a free slot for a test showtime');
}

/**
 * Adds a small room to the manager's cinema. A showtime that starts within the hour needs a room
 * of its own: the seeded rooms may still be taken by an earlier run.
 */
export async function createRoom(request, name) {
  const { user } = await apiGet(request, '/admin/context', await apiLogin(request, ACCOUNTS.manager));
  const response = await request.post(`${API_URL}/admin/rooms`, {
    headers: { Authorization: `Bearer ${await apiLogin(request, ACCOUNTS.admin)}` },
    data: { cinemaId: user.cinemaId, name, format: '2D', totalRows: 4, totalCols: 6 },
  });
  expect(response.ok(), `create room: ${response.status()} ${await response.text()}`).toBeTruthy();
}
