import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/auth/tokens.js';

const CINEMA_A = '11111111-1111-4111-8111-111111111101';
const CINEMA_B = '11111111-1111-4111-8111-111111111102';
const ROOM_1 = '33333333-3333-4333-8333-333333333301';
const ROOM_2 = '33333333-3333-4333-8333-333333333302';
const MOVIE_1 = '55555555-5555-4555-8555-555555555501';
const SHOWTIME_1 = '66666666-6666-4666-8666-666666666601';
const SHOWTIME_2 = '66666666-6666-4666-8666-666666666602';
const BOOKING_1 = 'b0000000-0000-4000-8000-000000000001';
const BOOKING_2 = 'b0000000-0000-4000-8000-000000000002';
const ADMIN_ID = '22222222-2222-4222-8222-222222222201';
const MANAGER_A_ID = '22222222-2222-4222-8222-222222222202';

const { state, mockDb, mockAuthService } = vi.hoisted(() => {
  const store = {
    cinemas: [],
    bookings: [],
    bookingSeats: [],
    bookingConcessions: [],
    showtimes: [],
    seats: [],
    profileById: new Map(),
  };

  function makeQuery(rawTable) {
    const table = rawTable.split(/\s+as\s+/i)[0];
    let criteria = {};
    const inChecks = [];
    const bare = (k) => (k.includes('.') ? k.split('.').pop() : k);

    const rowsFor = () => {
      if (table === 'cinemas') return store.cinemas;
      if (table === 'bookings') return store.bookings;
      if (table === 'booking_seats') return store.bookingSeats;
      if (table === 'booking_concessions') return store.bookingConcessions;
      if (table === 'showtimes') return store.showtimes;
      if (table === 'seats') return store.seats;
      return [];
    };

    const match = (row) => {
      const cOk = Object.entries(criteria).every(([k, v]) => row[k] === v || row[bare(k)] === v);
      const inOk = inChecks.every(([col, vals]) => vals.includes(row[col] ?? row[bare(col)]));
      return cOk && inOk;
    };

    const builder = {
      join() { return builder; },
      where(arg1, arg2, arg3) {
        if (typeof arg1 === 'object' && arg1 !== null) criteria = { ...criteria, ...arg1 };
        else if (arg3 === undefined && arg2 !== undefined) criteria[arg1] = arg2;
        return builder;
      },
      whereIn(col, vals) {
        inChecks.push([col, vals]);
        return builder;
      },
      whereNot() { return builder; },
      whereRaw() { return builder; },
      select() { return builder; },
      async first() {
        const found = rowsFor().find(match);
        return found ? { ...found } : undefined;
      },
      then(resolve, reject) {
        return Promise.resolve(rowsFor().filter(match).map((r) => ({ ...r }))).then(resolve, reject);
      },
    };
    return builder;
  }

  return {
    state: store,
    mockDb: vi.fn((t) => makeQuery(t)),
    mockAuthService: {
      getUserProfile: vi.fn(async (id) => store.profileById.get(id)),
    },
  };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));
vi.mock('../src/auth/auth.service.js', () => mockAuthService);

const { createApp } = await import('../src/app.js');

describe('GET /api/v1/admin/reports/revenue', () => {
  let app;
  let adminToken;
  let managerAToken;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = createApp({ enableRateLimit: false });

    state.profileById = new Map([
      [ADMIN_ID, { id: ADMIN_ID, role: 'admin', cinemaId: null, status: 'active', fullName: 'Admin' }],
      [MANAGER_A_ID, { id: MANAGER_A_ID, role: 'manager', cinemaId: CINEMA_A, status: 'active', fullName: 'Manager A' }],
    ]);
    state.cinemas = [{ id: CINEMA_A }, { id: CINEMA_B }];
    state.bookings = [
      {
        id: BOOKING_1,
        cinema_id: CINEMA_A,
        cinema_name: 'CinemaHub Q5',
        movie_id: MOVIE_1,
        movie_title: 'Mai',
        total_amount_vnd: 269000,
        status: 'confirmed',
        paid_at: new Date('2026-12-18T18:30:00.000Z'), // 2026-12-19 01:30 VN
        created_at: new Date('2026-12-18T18:25:00.000Z'),
      },
      {
        id: BOOKING_2,
        cinema_id: CINEMA_B,
        cinema_name: 'CinemaHub HN',
        movie_id: MOVIE_1,
        movie_title: 'Mai',
        total_amount_vnd: 150000,
        status: 'checked_in',
        paid_at: new Date('2026-12-18T10:00:00.000Z'), // 2026-12-18 17:00 VN
        created_at: new Date('2026-12-18T09:55:00.000Z'),
      },
    ];
    state.bookingSeats = [
      { booking_id: BOOKING_1, showtime_id: SHOWTIME_1, price_vnd: 95000, status: 'booked' },
      { booking_id: BOOKING_1, showtime_id: SHOWTIME_1, price_vnd: 95000, status: 'booked' },
      { booking_id: BOOKING_2, showtime_id: SHOWTIME_2, price_vnd: 150000, status: 'booked' },
    ];
    state.bookingConcessions = [{ booking_id: BOOKING_1, subtotal_vnd: 79000 }];
    state.showtimes = [
      {
        showtime_id: SHOWTIME_1,
        movie_id: MOVIE_1,
        cinema_id: CINEMA_A,
        room_id: ROOM_1,
        room_name: 'Phòng 01',
        cinema_name: 'CinemaHub Q5',
        starts_at: new Date('2026-12-19T12:00:00.000Z'), // 2026-12-19 VN
        total_rows: 2,
        total_cols: 2,
      },
      {
        showtime_id: SHOWTIME_2,
        movie_id: MOVIE_1,
        cinema_id: CINEMA_B,
        room_id: ROOM_2,
        room_name: 'Phòng HN',
        cinema_name: 'CinemaHub HN',
        starts_at: new Date('2026-12-18T12:00:00.000Z'), // 2026-12-18 VN
        total_rows: 2,
        total_cols: 2,
      },
    ];
    state.seats = [
      { room_id: ROOM_1, seat_type: 'standard', is_active: true },
      { room_id: ROOM_1, seat_type: 'standard', is_active: true },
      { room_id: ROOM_1, seat_type: 'standard', is_active: true },
      { room_id: ROOM_1, seat_type: 'standard', is_active: true },
      { room_id: ROOM_2, seat_type: 'standard', is_active: true },
      { room_id: ROOM_2, seat_type: 'standard', is_active: true },
    ];

    adminToken = await signAccessToken({ id: ADMIN_ID, role: 'admin', cinema_id: null });
    managerAToken = await signAccessToken({ id: MANAGER_A_ID, role: 'manager', cinema_id: CINEMA_A });
  });

  it('aggregates revenue, tickets, combos, time-series byDate, and occupancyRate for Admin', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reports/revenue?from=2026-12-17&to=2026-12-19')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary).toEqual({
      revenueVnd: 419000,
      ticketRevenueVnd: 340000,
      comboRevenueVnd: 79000,
      ticketsSold: 3,
      bookingsCount: 2,
      occupancyRate: 0.5,
    });
    expect(res.body.data.byMovie).toEqual([
      { movieId: MOVIE_1, movieTitle: 'Mai', revenueVnd: 419000, ticketsSold: 3, occupancyRate: 0.5 },
    ]);
    expect(res.body.data.byCinema).toEqual([
      { cinemaId: CINEMA_A, cinemaName: 'CinemaHub Q5', revenueVnd: 269000, ticketsSold: 2, occupancyRate: 0.5 },
      { cinemaId: CINEMA_B, cinemaName: 'CinemaHub HN', revenueVnd: 150000, ticketsSold: 1, occupancyRate: 0.5 },
    ]);
    expect(res.body.data.byDate).toEqual([
      { date: '2026-12-17', revenueVnd: 0, ticketsSold: 0, occupancyRate: 0 },
      { date: '2026-12-18', revenueVnd: 150000, ticketsSold: 1, occupancyRate: 0.5 },
      { date: '2026-12-19', revenueVnd: 269000, ticketsSold: 2, occupancyRate: 0.5 },
    ]);
    expect(res.body.data.occupancyByRoom).toHaveLength(2);
  });

  it('scopes manager reports to assigned cinema and rejects foreign cinemaId (404) & invalid date ranges (422)', async () => {
    const mgrRes = await request(app)
      .get('/api/v1/admin/reports/revenue?from=2026-12-01&to=2026-12-19')
      .set('Authorization', `Bearer ${managerAToken}`);

    expect(mgrRes.status).toBe(200);
    expect(mgrRes.body.data.cinemaId).toBe(CINEMA_A);
    expect(mgrRes.body.data.summary.revenueVnd).toBe(269000);
    expect(mgrRes.body.data.byCinema).toHaveLength(1);

    const idor = await request(app)
      .get(`/api/v1/admin/reports/revenue?from=2026-12-01&to=2026-12-19&cinemaId=${CINEMA_B}`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(idor.status).toBe(404);

    const badDates = await request(app)
      .get('/api/v1/admin/reports/revenue?from=2026-12-20&to=2026-12-19')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badDates.status).toBe(422);
  });
});
