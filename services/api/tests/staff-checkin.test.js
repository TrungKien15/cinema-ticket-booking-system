import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/auth/tokens.js';
import { signTicketVerificationToken } from '../src/bookings/ticket-token.js';

const CINEMA_A = '11111111-1111-4111-8111-111111111101';
const CINEMA_B = '11111111-1111-4111-8111-111111111102';
const STAFF_ID = '22222222-2222-4222-8222-222222222203';
const CUSTOMER_ID = '22222222-2222-4222-8222-222222222204';
const ADMIN_ID = '22222222-2222-4222-8222-222222222201';
const BOOKING_ID = 'b0000000-0000-4000-8000-000000000077';

const { state, mockDb, mockAuthService } = vi.hoisted(() => {
  const store = {
    bookings: [],
    bookingSeats: [],
    profileById: new Map(),
    forUpdateCalls: [],
  };

  function makeQuery(rawTable) {
    const table = rawTable.split(/\s+as\s+/i)[0];
    let criteria = {};
    const bare = (k) => (k.includes('.') ? k.split('.').pop() : k);

    const rowsFor = () => {
      if (table === 'bookings') return store.bookings;
      if (table === 'booking_seats') return store.bookingSeats;
      return [];
    };

    const match = (row) =>
      Object.entries(criteria).every(([k, v]) => row[k] === v || row[bare(k)] === v);

    const builder = {
      join() { return builder; },
      leftJoin() { return builder; },
      where(arg1, arg2) {
        if (typeof arg1 === 'object' && arg1 !== null) criteria = { ...criteria, ...arg1 };
        else if (arg2 !== undefined) criteria[arg1] = arg2;
        return builder;
      },
      forUpdate(...args) {
        store.forUpdateCalls.push(args);
        return builder;
      },
      orderBy() { return builder; },
      select() { return builder; },
      async first() {
        const found = rowsFor().find(match);
        return found ? { ...found } : undefined;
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
        return Promise.resolve(rowsFor().filter(match).map((r) => ({ ...r }))).then(resolve, reject);
      },
    };
    return builder;
  }

  const db = Object.assign((t) => makeQuery(t), {
    transaction: async (cb) => cb((t) => makeQuery(t)),
  });

  return {
    state: store,
    mockDb: db,
    mockAuthService: {
      getUserProfile: vi.fn(async (id) => store.profileById.get(id)),
    },
  };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));
vi.mock('../src/auth/auth.service.js', () => mockAuthService);

const { createApp } = await import('../src/app.js');

describe('POST /api/v1/staff/check-in', () => {
  let app;
  let staffToken;
  let adminToken;
  let customerToken;

  beforeEach(async () => {
    state.forUpdateCalls = [];
    vi.clearAllMocks();
    app = createApp({ enableRateLimit: false });

    state.profileById = new Map([
      [STAFF_ID, { id: STAFF_ID, role: 'staff', cinemaId: CINEMA_A, status: 'active', fullName: 'Nhân viên A' }],
      [ADMIN_ID, { id: ADMIN_ID, role: 'admin', cinemaId: null, status: 'active', fullName: 'Quản trị viên' }],
      [CUSTOMER_ID, { id: CUSTOMER_ID, role: 'customer', cinemaId: null, status: 'active', fullName: 'Khách hàng' }],
    ]);

    state.bookings = [
      {
        id: BOOKING_ID,
        booking_code: 'CIN2026CHK',
        cinema_id: CINEMA_A,
        status: 'confirmed',
        checked_in_at: null,
        checked_in_by: null,
        customer_name: 'Lê Khách',
        account_full_name: null,
        movie_title: 'Mưa Đỏ',
        cinema_name: 'CinemaHub Q5',
        room_name: 'Phòng 01',
        starts_at: new Date('2026-12-20T12:30:00.000Z'),
        format: '2D',
        showtime_status: 'on_sale',
      },
    ];
    state.bookingSeats = [
      { booking_id: BOOKING_ID, seat_code: 'A1', status: 'booked' },
      { booking_id: BOOKING_ID, seat_code: 'A2', status: 'booked' },
    ];

    staffToken = await signAccessToken({ id: STAFF_ID, role: 'staff', cinema_id: CINEMA_A });
    adminToken = await signAccessToken({ id: ADMIN_ID, role: 'admin', cinema_id: null });
    customerToken = await signAccessToken({ id: CUSTOMER_ID, role: 'customer', cinema_id: null });
  });

  it('checks in a valid ticket with HMAC QR verificationToken and blocks duplicate check-in (409)', async () => {
    const verificationToken = signTicketVerificationToken(BOOKING_ID, 'CIN2026CHK');

    const first = await request(app)
      .post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ bookingCode: 'CIN2026CHK', verificationToken });

    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    expect(first.body.data).toMatchObject({
      bookingCode: 'CIN2026CHK',
      customerName: 'Lê Khách',
      movieTitle: 'Mưa Đỏ',
      cinemaName: 'CinemaHub Q5',
      roomName: 'Phòng 01',
      format: '2D',
      seats: ['A1', 'A2'],
      status: 'checked_in',
    });
    expect(state.bookings[0].checked_in_by).toBe(STAFF_ID);
    expect(state.forUpdateCalls).toEqual([['b']]);

    // Second check-in returns 409 ALREADY_CHECKED_IN with checkedInAt timestamp
    const second = await request(app)
      .post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ bookingCode: 'CIN2026CHK' });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_CHECKED_IN');
    expect(second.body.error.details.checkedInAt).toEqual(expect.any(String));
  });

  it('checks tickets in from 60 minutes before the showtime, not earlier', async () => {
    const checkIn = () => request(app).post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${staffToken}`).send({ bookingCode: 'CIN2026CHK' });

    state.bookings[0].starts_at = new Date(Date.now() + 61 * 60_000);
    const early = await checkIn();
    expect(early.status).toBe(409);
    expect(early.body.error).toMatchObject({
      code: 'CHECK_IN_TOO_EARLY', details: { startsAt: state.bookings[0].starts_at.toISOString() },
    });
    expect(state.bookings[0].status).toBe('confirmed');

    state.bookings[0].starts_at = new Date(Date.now() + 59 * 60_000);
    expect((await checkIn()).status).toBe(200);
  });

  it('rejects forged QR token with 422 INVALID_TICKET_QR', async () => {
    const res = await request(app)
      .post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ bookingCode: 'CIN2026CHK', verificationToken: 'forged-token-value' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_TICKET_QR');
    expect(state.bookings[0].status).toBe('confirmed');
  });

  it('enforces RBAC, active account, cinema isolation (404 IDOR), and booking/showtime state errors', async () => {
    expect((await request(app).post('/api/v1/staff/check-in').send({ bookingCode: 'CIN2026CHK' })).status).toBe(401);

    const custRes = await request(app)
      .post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingCode: 'CIN2026CHK' });
    expect(custRes.status).toBe(403);

    state.profileById.set(STAFF_ID, {
      id: STAFF_ID,
      role: 'staff',
      cinemaId: CINEMA_B,
      status: 'active',
      fullName: 'Nhân viên B',
    });
    const wrongCinema = await request(app)
      .post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ bookingCode: 'CIN2026CHK' });
    expect(wrongCinema.status).toBe(404);
    expect(wrongCinema.body.error.code).toBe('BOOKING_NOT_FOUND');

    // Admin can check in across cinemas, but pending/cancelled/completed states return 409
    state.bookings[0].status = 'pending';
    const unpaid = await request(app)
      .post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bookingCode: 'CIN2026CHK' });
    expect(unpaid.status).toBe(409);
    expect(unpaid.body.error.code).toBe('BOOKING_NOT_PAID');

    state.bookings[0].status = 'confirmed';
    state.bookings[0].showtime_status = 'completed';
    const completed = await request(app)
      .post('/api/v1/staff/check-in')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bookingCode: 'CIN2026CHK' });
    expect(completed.status).toBe(409);
    expect(completed.body.error.code).toBe('SHOWTIME_COMPLETED');
  });
});
