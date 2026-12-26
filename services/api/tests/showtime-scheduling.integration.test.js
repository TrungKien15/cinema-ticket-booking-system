import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signAccessToken } from '../src/auth/tokens.js';

// Opt in with a migrated, disposable PostgreSQL database. Only our own fixtures are deleted.
describe.skipIf(!process.env.SCHEDULING_DATABASE_TEST_URL)('Showtime scheduling with PostgreSQL', () => {
  let db, app, managerToken, adminToken;
  const cinemaId = randomUUID(), otherCinemaId = randomUUID(), roomId = randomUUID(), otherRoomId = randomUUID();
  const movieId = randomUUID(), managerId = randomUUID(), adminId = randomUUID(), seatId = randomUUID();
  const startsAt = new Date(Date.now() + 7 * 86400000).toISOString();
  const data = { cinemaId, roomId, movieId, startsAt, basePriceVnd: 95000 };

  beforeAll(async () => {
    process.env.DATABASE_TEST_URL = process.env.SCHEDULING_DATABASE_TEST_URL;
    db = (await import('../src/config/db.js')).db;
    app = (await import('../src/app.js')).createApp({ enableRateLimit: false });
    await db.transaction(async (trx) => {
      await trx('cinemas').insert([cinemaId, otherCinemaId].map((id) => ({ id, name: `Scheduling ${id}`, slug: id, address: 'Test address', city: 'Test city' })));
      await trx('rooms').insert([
        { id: roomId, cinema_id: cinemaId, name: 'Room 01', format: '2D', total_rows: 1, total_cols: 1 },
        { id: otherRoomId, cinema_id: otherCinemaId, name: 'Room 02', format: 'IMAX', total_rows: 1, total_cols: 1 },
      ]);
      await trx('seats').insert({ id: seatId, room_id: roomId, row_label: 'A', seat_number: 1, seat_code: 'A1' });
      await trx('movies').insert({ id: movieId, title: 'Scheduling test movie', slug: movieId, duration_minutes: 120, release_date: '2026-12-01' });
      await trx('users').insert([
        { id: managerId, email: `${managerId}@example.test`, password_hash: 'unused', full_name: 'Manager', role: 'manager', cinema_id: cinemaId },
        { id: adminId, email: `${adminId}@example.test`, password_hash: 'unused', full_name: 'Admin', role: 'admin' },
      ]);
    });
    managerToken = await signAccessToken({ id: managerId, role: 'admin' }); // Current database role must override this claim.
    adminToken = await signAccessToken({ id: adminId, role: 'admin' });
  });

  async function clearShowtimes() {
    await db('bookings').whereIn('showtime_id', db('showtimes').select('id').where({ movie_id: movieId })).del();
    await db('showtimes').where({ movie_id: movieId }).del();
  }
  beforeEach(clearShowtimes);
  afterAll(async () => {
    if (!db) return;
    try {
      await clearShowtimes();
      await db('users').whereIn('id', [managerId, adminId]).del();
      await db('cinemas').whereIn('id', [cinemaId, otherCinemaId]).del();
      await db('movies').where({ id: movieId }).del();
    } finally { await db.destroy(); }
  });

  const create = (values = data, token = managerToken) => request(app).post('/api/v1/admin/showtimes').auth(token, { type: 'bearer' }).send(values);
  const update = (id, status) => request(app).patch(`/api/v1/admin/showtimes/${id}`).auth(managerToken, { type: 'bearer' }).send({ status });

  it('serializes simultaneous creates so only one overlapping showtime is stored', async () => {
    const responses = await Promise.all([create(), create()]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await db('showtimes').where({ room_id: roomId })).toHaveLength(1);
    expect(responses.find((response) => response.status === 409).body.error.code).toBe('SHOWTIME_OVERLAP');
  });

  it('allows adjacent showtimes and calculates the end using movie duration', async () => {
    const first = await create();
    expect(first.status).toBe(201);
    expect(first.body.data.format).toBe('2D');
    expect(new Date(first.body.data.endsAt) - new Date(startsAt)).toBe(120 * 60000);
    expect((await create({ ...data, startsAt: first.body.data.endsAt })).status).toBe(201);
  });

  it('publishes the created showtime and real seats to the booking APIs', async () => {
    const created = await create();
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    const listing = await request(app).get(`/api/v1/showtimes?movieId=${movieId}`);
    expect(listing.body.data.map((row) => row.id)).toContain(id);
    const seats = await request(app).get(`/api/v1/showtimes/${id}/seats`);
    expect(seats.status).toBe(200);
    expect(seats.body.data.seats).toEqual([expect.objectContaining({ id: seatId, status: 'available' })]);
    const hold = await request(app).post('/api/v1/bookings/hold').send({ showtimeId: id, seatIds: [seatId] });
    expect(hold.status).toBe(200);
    expect(hold.body.success).toBe(true);
  });

  it('refuses a start time in the past, and starting more than 60 minutes early', async () => {
    expect((await create({ ...data, startsAt: new Date(Date.now() - 60_000).toISOString() })).body.error.code).toBe('SHOWTIME_IN_PAST');
    const created = await create();
    expect((await update(created.body.data.id, 'started')).body.error.code).toBe('SHOWTIME_TOO_EARLY');
  });

  it('charges the holiday price and lists the lowest price', async () => {
    const nextYear = new Date().getUTCFullYear() + 1;
    const name = `Holiday ${movieId}`;
    await db('pricing_rules').where({ format: '2D', seat_type: 'standard', day_type: 'holiday' }).del();
    await db('pricing_rules').insert({ name, format: '2D', seat_type: 'standard', day_type: 'holiday', price_vnd: 133000 });
    try {
      const created = await create({ ...data, startsAt: `${nextYear}-09-02T19:00:00+07:00` });
      expect(created.body.data.minPriceVnd).toBe(133000);
      const seats = await request(app).get(`/api/v1/showtimes/${created.body.data.id}/seats`);
      expect(seats.body.data.seats[0].priceVnd).toBe(133000);
      const hold = await request(app).post('/api/v1/bookings/hold').send({ showtimeId: created.body.data.id, seatIds: [seatId] });
      expect(hold.body.data.totalSeatAmountVnd).toBe(133000);
      expect((await request(app).get(`/api/v1/movies/${movieId}`)).body.data.minPriceVnd).toBe(133000);
    } finally { await db('pricing_rules').where({ name }).del(); }
  });

  it('enforces forward lifecycle and removes started shows from on-sale listings', async () => {
    const created = await create({ ...data, startsAt: new Date(Date.now() + 30 * 60_000).toISOString() });
    const id = created.body.data.id;
    expect((await update(id, 'completed')).status).toBe(409);
    expect((await update(id, 'started')).body.data.status).toBe('started');
    const listing = await request(app).get(`/api/v1/showtimes?movieId=${movieId}`);
    expect(listing.body.data).toEqual([]);
    expect((await update(id, 'on_sale')).status).toBe(409);
    expect((await update(id, 'completed')).body.data.status).toBe('completed');
    expect((await update(id, 'started')).status).toBe(409);
  });

  it('isolates manager listing, room choices, creation and updates by current database assignment', async () => {
    const own = await create();
    const foreign = await create({ ...data, cinemaId: otherCinemaId, roomId: otherRoomId }, adminToken);
    expect(foreign.status).toBe(201);
    const listing = await request(app).get('/api/v1/admin/showtimes').auth(managerToken, { type: 'bearer' });
    expect(listing.body.data.map((row) => row.id)).toEqual([own.body.data.id]);
    expect((await request(app).get(`/api/v1/admin/showtimes/rooms?cinemaId=${otherCinemaId}`).auth(managerToken, { type: 'bearer' })).status).toBe(404);
    expect((await create({ ...data, cinemaId: otherCinemaId, roomId: otherRoomId })).status).toBe(404);
    expect((await update(foreign.body.data.id, 'started')).status).toBe(404);
  });

  it('rejects a room from another cinema and an unsupported room format', async () => {
    expect((await create({ ...data, roomId: otherRoomId })).status).toBe(400);
    expect((await create({ ...data, format: 'IMAX' })).status).toBe(422);
  });
});
