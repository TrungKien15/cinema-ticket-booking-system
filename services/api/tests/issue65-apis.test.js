import bcrypt from 'bcrypt';
import pg from 'pg';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashToken, signAccessToken } from '../src/auth/tokens.js';

const CINEMA_A = '11111111-1111-4111-8111-111111111101';
const CINEMA_B = '11111111-1111-4111-8111-111111111102';
const ADMIN_ID = '22222222-2222-4222-8222-222222222201';
const MANAGER_A_ID = '22222222-2222-4222-8222-222222222202';
const STAFF_A_ID = '22222222-2222-4222-8222-222222222203';
const CUSTOMER_ID = '22222222-2222-4222-8222-222222222204';
const MOVIE_ID = '55555555-5555-4555-8555-555555555501';
const SHOWTIME_A = '66666666-6666-4666-8666-666666666601';
const SHOWTIME_B = '66666666-6666-4666-8666-666666666602';
const BOOKING_A1 = 'b0000000-0000-4000-8000-000000000001';
const BOOKING_A2 = 'b0000000-0000-4000-8000-000000000002';
const BOOKING_B1 = 'b0000000-0000-4000-8000-000000000003';
const GENRE_ID = '44444444-4444-4444-8444-444444444499';

const { state, mockDb, listShowtimesMock } = vi.hoisted(() => {
  const store = {
    cinemas: [],
    users: [],
    refreshTokens: [],
    emailTokens: [],
    genres: [],
    movies: [],
    movieGenres: [],
    showtimes: [],
    bookings: [],
    bookingSeats: [],
  };

  function bare(col) {
    return col.includes('.') ? col.split('.').pop() : col;
  }

  function makeQuery(rawTable) {
    const table = rawTable.split(/\s+as\s+/i)[0];
    let criteria = {};
    const whereFns = [];
    const inChecks = [];
    const nullChecks = [];
    const ops = [];

    const rowsFor = () => {
      if (table === 'cinemas') return store.cinemas;
      if (table === 'users') return store.users;
      if (table === 'refresh_tokens') return store.refreshTokens;
      if (table === 'email_verification_tokens') return store.emailTokens;
      if (table === 'genres') return store.genres;
      if (table === 'movies') return store.movies;
      if (table === 'movie_genres') return store.movieGenres;
      if (table === 'showtimes') return store.showtimes;
      if (table === 'bookings') return store.bookings;
      if (table === 'booking_seats') return store.bookingSeats;
      return [];
    };

    const match = (row) => {
      const cOk = Object.entries(criteria).every(([k, v]) => row[k] === v || row[bare(k)] === v);
      const inOk = inChecks.every(([col, vals]) => vals.includes(row[col] ?? row[bare(col)]));
      const nullOk = nullChecks.every((col) => (row[col] ?? row[bare(col)]) == null);
      const opOk = ops.every(([col, op, val]) => {
        const rv = row[col] ?? row[bare(col)];
        if (op === '>=') return new Date(rv) >= new Date(val);
        if (op === '<') return new Date(rv) < new Date(val);
        return true;
      });
      const fnOk = whereFns.every((fn) => fn(row));
      return cOk && inOk && nullOk && opOk && fnOk;
    };

    let limitCount = null;
    let offsetCount = 0;

    const builder = {
      join() { return builder; },
      leftJoin(t, leftCol, rightCol) {
        if (t.startsWith('cinemas') && table === 'users') {
          builder._attachCinema = true;
        }
        void leftCol;
        void rightCol;
        return builder;
      },
      where(arg1, arg2, arg3) {
        if (typeof arg1 === 'function') {
          const collected = [];
          const sub = {
            where(c, op, p) {
              if (op === 'ilike') collected.push({ c: bare(c), p });
              return sub;
            },
            orWhere(c, op, p) {
              if (op === 'ilike') collected.push({ c: bare(c), p });
              return sub;
            },
          };
          arg1(sub);
          if (collected.length > 0) {
            whereFns.push((row) =>
              collected.some(({ c, p }) => {
                const needle = p.replace(/^%|%$/g, '').toLowerCase();
                return String(row[c] ?? '').toLowerCase().includes(needle);
              })
            );
          }
          return builder;
        }
        if (typeof arg1 === 'object' && arg1 !== null) {
          criteria = { ...criteria, ...arg1 };
        } else if (arg3 !== undefined) {
          ops.push([arg1, arg2, arg3]);
        } else if (arg2 !== undefined) {
          criteria[arg1] = arg2;
        }
        return builder;
      },
      orWhere(arg1, arg2) {
        if (typeof arg1 === 'object' && arg1 !== null) {
          const prev = criteria;
          criteria = {};
          whereFns.push((row) =>
            Object.entries(prev).every(([k, v]) => row[k] === v || row[bare(k)] === v) ||
            Object.entries(arg1).every(([k, v]) => row[k] === v || row[bare(k)] === v)
          );
        } else if (arg2 !== undefined) {
          criteria[arg1] = arg2;
        }
        return builder;
      },
      whereRaw(sql, params) {
        if (sql.includes('LOWER(name) = LOWER(?)')) {
          const target = String(params[0]).toLowerCase();
          criteria = {};
          whereFns.push((row) => String(row.name || '').toLowerCase() === target);
        }
        return builder;
      },
      whereIn(col, vals) {
        inChecks.push([col, vals]);
        return builder;
      },
      whereNull(col) {
        nullChecks.push(col);
        return builder;
      },
      forUpdate() { return builder; },
      distinct() { return builder; },
      select() { return builder; },
      orderBy() { return builder; },
      limit(n) { limitCount = n; return builder; },
      offset(n) { offsetCount = n; return builder; },
      clone() { return builder; },
      count() {
        builder._isCount = true;
        return builder;
      },
      async first() {
        if (builder._isCount) {
          const count = rowsFor().filter(match).length;
          return { total: String(count) };
        }
        const found = rowsFor().find(match);
        if (!found) return undefined;
        const copy = { ...found };
        if (builder._attachCinema) {
          const cinema = store.cinemas.find((c) => c.id === copy.cinema_id);
          copy.cinema_name = cinema?.name ?? null;
        }
        return copy;
      },
      insert(payload) {
        const items = Array.isArray(payload) ? payload : [payload];
        const list = rowsFor();
        const inserted = items.map((item) => {
          const row = {
            id: item.id || GENRE_ID,
            created_at: new Date(),
            updated_at: new Date(),
            ...item,
          };
          list.push(row);
          return { ...row };
        });
        return {
          returning: async () => inserted,
          then: (resolve) => Promise.resolve(inserted).then(resolve),
        };
      },
      async update(fields) {
        let count = 0;
        for (const row of rowsFor()) {
          if (match(row)) {
            Object.assign(row, fields);
            count += 1;
          }
        }
        return count;
      },
      then(resolve, reject) {
        let items = rowsFor().filter(match).map((r) => {
          const copy = { ...r };
          if (builder._attachCinema) {
            const cinema = store.cinemas.find((c) => c.id === copy.cinema_id);
            copy.cinema_name = cinema?.name ?? null;
          }
          return copy;
        });
        if (offsetCount) items = items.slice(offsetCount);
        if (limitCount !== null) items = items.slice(0, limitCount);
        return Promise.resolve(items).then(resolve, reject);
      },
    };
    return builder;
  }

  const db = Object.assign((t) => makeQuery(t), {
    raw: vi.fn((sql) => sql),
    fn: { now: vi.fn(() => 'NOW()') },
    transaction: async (cb) => cb((t) => makeQuery(t)),
  });

  return {
    state: store,
    mockDb: db,
    listShowtimesMock: vi.fn(),
  };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));
vi.mock('../src/catalog/showtimes.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listShowtimes: listShowtimesMock,
  };
});

const { createApp } = await import('../src/app.js');
const moviesService = await import('../src/catalog/movies.service.js');

describe('Issue #65 APIs & Nguyên releaseDate fix', () => {
  let app;
  let adminToken;
  let managerAToken;
  let staffAToken;
  let customerToken;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = createApp({ enableRateLimit: false });
    const passwordHash = await bcrypt.hash('OldPass123', 4);

    state.cinemas = [
      { id: CINEMA_A, name: 'CinemaHub Q5' },
      { id: CINEMA_B, name: 'CinemaHub HN' },
    ];
    state.users = [
      {
        id: ADMIN_ID,
        email: 'admin@cinema.vn',
        password_hash: passwordHash,
        full_name: 'Admin',
        phone: '0901000001',
        role: 'admin',
        cinema_id: null,
        status: 'active',
        email_verified_at: new Date(),
        created_at: new Date('2026-12-01T00:00:00.000Z'),
      },
      {
        id: MANAGER_A_ID,
        email: 'manager@cinema.vn',
        password_hash: passwordHash,
        full_name: 'Manager A',
        phone: '0901000002',
        role: 'manager',
        cinema_id: CINEMA_A,
        status: 'active',
        email_verified_at: new Date(),
        created_at: new Date('2026-12-02T00:00:00.000Z'),
      },
      {
        id: STAFF_A_ID,
        email: 'staff@cinema.vn',
        password_hash: passwordHash,
        full_name: 'Staff A',
        phone: '0901000003',
        role: 'staff',
        cinema_id: CINEMA_A,
        status: 'active',
        email_verified_at: new Date(),
        created_at: new Date('2026-12-03T00:00:00.000Z'),
      },
      {
        id: CUSTOMER_ID,
        email: 'customer@cinema.vn',
        password_hash: passwordHash,
        full_name: 'Lê Khách',
        phone: '0901000004',
        role: 'customer',
        cinema_id: null,
        status: 'active',
        email_verified_at: new Date(),
        created_at: new Date('2026-12-04T00:00:00.000Z'),
      },
    ];
    state.refreshTokens = [
      { id: 'rt-1', user_id: CUSTOMER_ID, revoked_at: null },
    ];
    state.emailTokens = [];
    state.genres = [{ id: '44444444-4444-4444-8444-444444444401', name: 'Hành động', slug: 'hanh-dong' }];
    state.movies = [];
    state.movieGenres = [];
    state.showtimes = [
      {
        id: SHOWTIME_A,
        cinema_id: CINEMA_A,
        starts_at: new Date('2026-12-25T12:30:00.000Z'),
        format: '2D',
        status: 'started',
        movie_title: 'Mai',
        room_name: 'Phòng 01',
      },
      {
        id: SHOWTIME_B,
        cinema_id: CINEMA_B,
        starts_at: new Date('2026-12-25T13:30:00.000Z'),
        format: '3D',
        status: 'on_sale',
        movie_title: 'Dune 2',
        room_name: 'Phòng HN',
      },
    ];
    state.bookings = [
      {
        id: BOOKING_A1,
        bookingCode: 'CINA1',
        booking_code: 'CINA1',
        cinema_id: CINEMA_A,
        showtime_id: SHOWTIME_A,
        movieId: MOVIE_ID,
        movieTitle: 'Mai',
        posterUrl: '/posters/mai.svg',
        cinemaName: 'CinemaHub Q5',
        cinemaAddress: '227 NVC',
        roomName: 'Phòng 01',
        startsAt: new Date('2026-12-25T12:30:00.000Z'),
        format: '2D',
        status: 'checked_in',
        checked_in_at: new Date('2026-12-25T12:00:00.000Z'),
        totalAmountVnd: 190000,
        paidAt: new Date('2026-12-24T10:00:00.000Z'),
        createdAt: new Date('2026-12-24T09:55:00.000Z'),
        created_at: new Date('2026-12-24T09:55:00.000Z'),
        showtimeStatus: 'started',
        customer_name: 'Nguyễn A',
        customerName: 'Nguyễn A',
        customerEmail: 'a@test.vn',
        customerPhone: '0911111111',
        seats: ['A1', 'A2'],
      },
      {
        id: BOOKING_A2,
        bookingCode: 'CINA2',
        booking_code: 'CINA2',
        cinema_id: CINEMA_A,
        showtime_id: SHOWTIME_A,
        movieId: MOVIE_ID,
        movieTitle: 'Mai',
        posterUrl: '/posters/mai.svg',
        cinemaName: 'CinemaHub Q5',
        cinemaAddress: '227 NVC',
        roomName: 'Phòng 01',
        startsAt: new Date('2026-12-25T12:30:00.000Z'),
        format: '2D',
        status: 'confirmed',
        checked_in_at: null,
        totalAmountVnd: 95000,
        paidAt: new Date('2026-12-24T11:00:00.000Z'),
        createdAt: new Date('2026-12-24T10:55:00.000Z'),
        created_at: new Date('2026-12-24T10:55:00.000Z'),
        showtimeStatus: 'started',
        customer_name: '',
        account_full_name: 'Lê Khách',
        customerName: 'Lê Khách',
        customerEmail: 'customer@cinema.vn',
        customerPhone: '',
        seats: ['B1'],
      },
      {
        id: BOOKING_B1,
        bookingCode: 'CINB1',
        booking_code: 'CINB1',
        cinema_id: CINEMA_B,
        showtime_id: SHOWTIME_B,
        movieId: MOVIE_ID,
        movieTitle: 'Dune 2',
        posterUrl: null,
        cinemaName: 'CinemaHub HN',
        cinemaAddress: '241 Xuân Thủy',
        roomName: 'Phòng HN',
        startsAt: new Date('2026-12-25T13:30:00.000Z'),
        format: '3D',
        status: 'confirmed',
        checked_in_at: null,
        totalAmountVnd: 110000,
        paidAt: new Date('2026-12-24T12:00:00.000Z'),
        createdAt: new Date('2026-12-24T11:55:00.000Z'),
        created_at: new Date('2026-12-24T11:55:00.000Z'),
        showtimeStatus: 'on_sale',
        customer_name: 'Khách HN',
        customerName: 'Khách HN',
        customerEmail: 'hn@test.vn',
        customerPhone: '0922222222',
        seats: ['C1'],
      },
    ];
    state.bookingSeats = [
      { booking_id: BOOKING_A1, seat_code: 'A1', status: 'booked' },
      { booking_id: BOOKING_A1, seat_code: 'A2', status: 'booked' },
      { booking_id: BOOKING_A2, seat_code: 'B1', status: 'booked' },
      { booking_id: BOOKING_B1, seat_code: 'C1', status: 'booked' },
    ];

    adminToken = await signAccessToken({ id: ADMIN_ID, role: 'admin', cinema_id: null });
    managerAToken = await signAccessToken({ id: MANAGER_A_ID, role: 'manager', cinema_id: CINEMA_A });
    staffAToken = await signAccessToken({ id: STAFF_A_ID, role: 'staff', cinema_id: CINEMA_A });
    customerToken = await signAccessToken({ id: CUSTOMER_ID, role: 'customer', cinema_id: null });
  });

  it('registers pg OID 1082 DATE parser and formats local Date release_date without shifting back 1 day', async () => {
    await vi.importActual('../src/config/db.js');
    expect(pg.types.getTypeParser(1082)('2026-11-15')).toBe('2026-11-15');

    state.movies = [
      {
        id: MOVIE_ID,
        title: 'Mai',
        slug: 'mai',
        description: '',
        duration_minutes: 131,
        release_date: new Date(2026, 10, 15, 0, 0, 0),
        age_rating: 'T18',
        poster_url: '/posters/mai.svg',
        trailer_url: null,
        director: 'Trấn Thành',
        cast: '',
        status: 'now_showing',
      },
    ];

    const movie = await moviesService.getMovieByIdOrSlug('mai');
    expect(movie.releaseDate).toBe('2026-11-15');
  });

  it('serves GET /admin/bookings with cinema isolation for manager and full view for admin', async () => {
    const forbidden = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    const mgrOtherCinema = await request(app)
      .get(`/api/v1/admin/bookings?cinemaId=${CINEMA_B}`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(mgrOtherCinema.status).toBe(404);

    const mgrRes = await request(app)
      .get('/api/v1/admin/bookings?q=CINA1')
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(mgrRes.status).toBe(200);
    expect(mgrRes.body.data).toHaveLength(1);
    expect(mgrRes.body.data[0]).toMatchObject({
      bookingCode: 'CINA1',
      customerName: 'Nguyễn A',
      customerEmail: 'a@test.vn',
      customerPhone: '0911111111',
    });

    const badRange = await request(app)
      .get('/api/v1/admin/bookings?from=2026-12-25&to=2026-12-20')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badRange.status).toBe(422);
  });

  it('serves GET /staff/showtimes and GET /staff/showtimes/:id/attendees with seat-based counts and cinema isolation', async () => {
    listShowtimesMock.mockResolvedValue({
      items: [
        {
          id: SHOWTIME_A,
          movieId: MOVIE_ID,
          movieTitle: 'Mai',
          cinemaId: CINEMA_A,
          cinemaName: 'CinemaHub Q5',
          roomId: '33333333-3333-4333-8333-333333333301',
          roomName: 'Phòng 01',
          format: '2D',
          startsAt: '2026-12-25T12:30:00.000Z',
          endsAt: '2026-12-25T14:41:00.000Z',
          basePriceVnd: 95000,
          status: 'started',
        },
      ],
      meta: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
    });

    const stRes = await request(app)
      .get('/api/v1/staff/showtimes?date=2026-12-25')
      .set('Authorization', `Bearer ${staffAToken}`);
    expect(stRes.status).toBe(200);
    expect(listShowtimesMock).toHaveBeenCalledWith(
      expect.objectContaining({ cinemaId: CINEMA_A, date: '2026-12-25', status: 'all' })
    );

    const foreignAttendees = await request(app)
      .get(`/api/v1/staff/showtimes/${SHOWTIME_B}/attendees`)
      .set('Authorization', `Bearer ${staffAToken}`);
    expect(foreignAttendees.status).toBe(404);

    const attRes = await request(app)
      .get(`/api/v1/staff/showtimes/${SHOWTIME_A}/attendees`)
      .set('Authorization', `Bearer ${staffAToken}`);
    expect(attRes.status).toBe(200);
    expect(attRes.body.data.summary).toEqual({ ticketsSold: 3, checkedIn: 2 });
    expect(attRes.body.data.attendees).toEqual([
      {
        bookingCode: 'CINA1',
        customerName: 'Nguyễn A',
        seats: ['A1', 'A2'],
        status: 'checked_in',
        checkedInAt: '2026-12-25T12:00:00.000Z',
      },
      {
        bookingCode: 'CINA2',
        customerName: 'Lê Khách',
        seats: ['B1'],
        status: 'confirmed',
        checkedInAt: null,
      },
    ]);
    expect(attRes.text).not.toContain('a@test.vn');
    expect(attRes.text).not.toContain('0911111111');
  });

  it('enforces admin-only user management, role-cinema rules, self-protection (409), and token revocation on lock', async () => {
    const mgrDenied = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(mgrDenied.status).toBe(403);

    const listRes = await request(app)
      .get('/api/v1/admin/users?q=customer')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].cinemaName).toBeNull();

    const selfLock = await request(app)
      .patch(`/api/v1/admin/users/${ADMIN_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'locked' });
    expect(selfLock.status).toBe(409);

    const staffNoCinema = await request(app)
      .patch(`/api/v1/admin/users/${CUSTOMER_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'staff' });
    expect(staffNoCinema.status).toBe(422);

    const customerWithCinema = await request(app)
      .patch(`/api/v1/admin/users/${STAFF_A_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'customer', cinemaId: CINEMA_A });
    expect(customerWithCinema.status).toBe(422);

    const lockRes = await request(app)
      .patch(`/api/v1/admin/users/${CUSTOMER_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'locked' });
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.data.status).toBe('locked');
    expect(state.refreshTokens[0].revoked_at).toBeTruthy();

    const promoteRes = await request(app)
      .patch(`/api/v1/admin/users/${CUSTOMER_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'staff', cinemaId: CINEMA_B, status: 'active' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data).toMatchObject({
      role: 'staff',
      cinemaId: CINEMA_B,
      cinemaName: 'CinemaHub HN',
      status: 'active',
    });
  });

  it('supports PATCH /auth/me to update name and clear phoneNumber without changing email', async () => {
    const invalidPhone = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ fullName: 'Trần Minh', phoneNumber: '123' });
    expect(invalidPhone.status).toBe(422);

    const updateRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ fullName: 'Trần Minh', phoneNumber: null, email: 'hacker@cinema.vn' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user).toMatchObject({
      email: 'customer@cinema.vn',
      fullName: 'Trần Minh',
      phoneNumber: null,
    });
  });

  it('allows only admin to create genres via POST /admin/genres and rejects duplicates with 409', async () => {
    const mgrRes = await request(app)
      .post('/api/v1/admin/genres')
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ name: 'Kinh dị' });
    expect(mgrRes.status).toBe(403);

    const dupRes = await request(app)
      .post('/api/v1/admin/genres')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'hành động' });
    expect(dupRes.status).toBe(409);

    const createdRes = await request(app)
      .post('/api/v1/admin/genres')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Kinh dị' });
    expect(createdRes.status).toBe(201);
    expect(createdRes.body.data).toEqual({ id: GENRE_ID, name: 'Kinh dị', slug: 'kinh-di' });
  });

  it('handles forgot-password uniformly and completes single-use reset-password with refresh token revocation', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: true, status: 200 });

    const unknownRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'missing@cinema.vn' });
    expect(unknownRes.status).toBe(200);

    const knownRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'CUSTOMER@cinema.vn' });
    expect(knownRes.status).toBe(200);
    expect(knownRes.body.data.message).toBe(unknownRes.body.data.message);
    expect(state.emailTokens).toHaveLength(1);
    expect(state.emailTokens[0].purpose).toBe('reset_password');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const resetBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    const token = new URL(resetBody.resetUrl).searchParams.get('token');
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    const badTokenRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: '0'.repeat(64), newPassword: 'NewPass123' });
    expect(badTokenRes.status).toBe(400);

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'NewPass123' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data).toEqual({ passwordReset: true });
    expect(state.refreshTokens[0].revoked_at).toBeTruthy();

    const updatedUser = state.users.find((u) => u.id === CUSTOMER_ID);
    expect(await bcrypt.compare('NewPass123', updatedUser.password_hash)).toBe(true);

    const replayRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'AnotherPass123' });
    expect(replayRes.status).toBe(410);

    // Explicitly verify expired token branch
    const expiredRaw = 'a'.repeat(64);
    state.emailTokens.push({
      id: 'tok-expired',
      user_id: CUSTOMER_ID,
      token_hash: hashToken(expiredRaw),
      purpose: 'reset_password',
      expires_at: new Date(Date.now() - 1000),
      used_at: null,
    });
    const expiredRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: expiredRaw, newPassword: 'AnotherPass123' });
    expect(expiredRes.status).toBe(410);
  });
});
