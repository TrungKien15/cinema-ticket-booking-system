import { generateKeyPairSync } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import { env } from '../src/config/env.js';
import { signAccessToken } from '../src/auth/tokens.js';
import { verifyServiceToken } from '../src/middlewares/internal-auth.js';

const { state, mockDb } = vi.hoisted(() => {
  const store = {
    bookings: [],
    bookingSeats: [],
    concessions: [],
    bookingConcessions: [],
    showtimes: [],
    movies: [],
    rooms: [],
    cinemas: [],
  };

  function makeQuery(table) {
    let criteria = {};
    const inChecks = [];
    const joins = [];

    const match = (row) => {
      const cOk = Object.entries(criteria).every(([k, v]) => {
        const bareKey = k.includes('.') ? k.split('.').pop() : k;
        return row[k] === v || row[bareKey] === v;
      });
      const inOk = inChecks.every(([col, vals]) => {
        const bareCol = col.includes('.') ? col.split('.').pop() : col;
        return vals.includes(row[col] ?? row[bareCol]);
      });
      return cOk && inOk;
    };

    const rowsForTable = () => {
      if (table.startsWith('bookings')) return store.bookings;
      if (table.startsWith('booking_seats')) return store.bookingSeats;
      if (table.startsWith('concessions')) return store.concessions;
      if (table.startsWith('booking_concessions')) return store.bookingConcessions;
      return [];
    };

    const buildStatusRow = (b) => {
      const st = store.showtimes.find((s) => s.id === b.showtime_id) ?? {};
      const m = store.movies.find((x) => x.id === st.movie_id) ?? {};
      const r = store.rooms.find((x) => x.id === st.room_id) ?? {};
      const c = store.cinemas.find((x) => x.id === b.cinema_id) ?? {};
      return {
        ...b,
        movie_title: m.title,
        cinema_name: c.name,
        cinema_address: c.address,
        room_name: r.name,
        format: st.format,
        starts_at: st.starts_at,
      };
    };

    const builder = {
      join(joinedTable) {
        joins.push(joinedTable);
        return builder;
      },
      where(arg1, arg2) {
        if (typeof arg1 === 'object' && arg1 !== null) {
          criteria = { ...criteria, ...arg1 };
        } else if (typeof arg1 === 'string' && arg2 !== undefined) {
          criteria[arg1] = arg2;
        }
        return builder;
      },
      whereIn(col, vals) {
        inChecks.push([col, vals]);
        return builder;
      },
      forUpdate() {
        return builder;
      },
      orderBy() {
        return builder;
      },
      select() {
        return builder;
      },
      async first() {
        const found = rowsForTable().find(match);
        if (!found) return undefined;
        if (table.startsWith('bookings') && joins.length > 0) {
          return buildStatusRow(found);
        }
        return { ...found };
      },
      async insert(payload) {
        if (table.startsWith('booking_concessions')) {
          const rows = Array.isArray(payload) ? payload : [payload];
          rows.forEach((r) => store.bookingConcessions.push({ ...r }));
          return rows;
        }
        return [];
      },
      async update(fields) {
        let count = 0;
        for (const row of rowsForTable()) {
          if (match(row)) {
            Object.assign(row, fields);
            count += 1;
          }
        }
        return count;
      },
      async del() {
        if (table.startsWith('booking_concessions')) {
          const before = store.bookingConcessions.length;
          store.bookingConcessions = store.bookingConcessions.filter((row) => !match(row));
          return before - store.bookingConcessions.length;
        }
        return 0;
      },
      then(resolve, reject) {
        let result = rowsForTable().filter(match).map((r) => ({ ...r }));
        if (table.startsWith('booking_concessions') && joins.length > 0) {
          result = result.map((bc) => {
            const co = store.concessions.find((c) => c.id === bc.concession_id) ?? {};
            return { ...bc, id: co.id, name: co.name };
          });
        }
        return Promise.resolve(result).then(resolve, reject);
      },
    };

    return builder;
  }

  const dbFn = Object.assign((table) => makeQuery(table), {
    transaction: async (cb) => cb((table) => makeQuery(table)),
  });

  return { state: store, mockDb: dbFn };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));

const { createApp } = await import('../src/app.js');

const BOOKING_ID = 'b0000000-0000-4000-8000-000000000042';
const SHOWTIME_ID = '66666666-6666-4666-8666-666666666601';
const CINEMA_ID = '11111111-1111-4111-8111-111111111101';
const CONCESSION_1 = '77777777-7777-4777-8777-777777777701';
const CONCESSION_INACTIVE = '77777777-7777-4777-8777-777777777799';
const TX_CODE = 'a0000000-0000-4000-8000-000000000042';
const ATTEMPT_ID = 'c0000000-0000-4000-8000-000000000042';
const USER_ID = '22222222-2222-4222-8222-222222222204';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222205';

describe('Booking Transaction & Simulated Payment Proxy (K3.1)', () => {
  let app;
  let publicKey;
  let privateKeyBase64;
  let fetchSpy;

  beforeEach(() => {
    app = createApp({ enableRateLimit: false });
    const pair = generateKeyPairSync('ed25519');
    publicKey = pair.publicKey;
    privateKeyBase64 = pair.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
    process.env.PAYMENT_SERVICE_TOKEN_PRIVATE_KEY = privateKeyBase64;

    state.cinemas = [{ id: CINEMA_ID, name: 'CinemaHub Nguyễn Văn Cừ', address: '227 Nguyễn Văn Cừ' }];
    state.rooms = [{ id: '33333333-3333-4333-8333-333333333301', name: 'Phòng 01' }];
    state.movies = [{ id: '55555555-5555-4555-8555-555555555501', title: 'Mai' }];
    state.showtimes = [
      {
        id: SHOWTIME_ID,
        movie_id: '55555555-5555-4555-8555-555555555501',
        room_id: '33333333-3333-4333-8333-333333333301',
        format: '2D',
        starts_at: new Date(Date.now() + 3_600_000),
      },
    ];
    state.concessions = [
      { id: CONCESSION_1, name: 'Combo Solo Ngọt Ngào', price_vnd: 79000, is_active: true },
      { id: CONCESSION_INACTIVE, name: 'Combo Cũ', price_vnd: 50000, is_active: false },
    ];
    state.bookings = [
      {
        id: BOOKING_ID,
        booking_code: 'CIN2026K31',
        hold_token: 'hold-k31-token',
        showtime_id: SHOWTIME_ID,
        cinema_id: CINEMA_ID,
        user_id: null,
        customer_name: null,
        customer_email: null,
        customer_phone: null,
        total_amount_vnd: 190000,
        status: 'pending',
        hold_expires_at: new Date(Date.now() + 600_000),
        payment_intent_id: null,
        paid_at: null,
      },
    ];
    state.bookingSeats = [
      { id: 'bs-1', booking_id: BOOKING_ID, seat_code: 'A1', seat_type: 'standard', price_vnd: 85000, status: 'held' },
      { id: 'bs-2', booking_id: BOOKING_ID, seat_code: 'C1', seat_type: 'vip', price_vnd: 105000, status: 'held' },
    ];
    state.bookingConcessions = [];
  });

  afterEach(() => {
    delete process.env.PAYMENT_SERVICE_TOKEN_PRIVATE_KEY;
    fetchSpy?.mockRestore();
    vi.restoreAllMocks();
  });

  it('computes server-side seat + combo totals, calls Payment create-intent with Ed25519 JWT, and syncs hold expiry', async () => {
    const paymentExpiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        data: {
          bookingId: BOOKING_ID,
          transactionCode: TX_CODE,
          amountVnd: 190000 + 79000 * 2,
          status: 'pending',
          expiresAt: paymentExpiresAt,
        },
      }),
    });

    const userToken = await signAccessToken({ id: USER_ID, role: 'customer', cinema_id: null });

    const res = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        holdToken: 'hold-k31-token',
        customerName: 'Trần Trung Kiên',
        customerEmail: 'kien@cinema.vn',
        customerPhone: '0901234567',
        combos: [{ concessionId: CONCESSION_1, quantity: 2 }],
      });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      bookingId: BOOKING_ID,
      bookingCode: 'CIN2026K31',
      seatTotalVnd: 190000,
      comboTotalVnd: 158000,
      totalAmountVnd: 348000,
      holdExpiresAt: paymentExpiresAt,
      payment: {
        transactionCode: TX_CODE,
        amountVnd: 348000,
      },
    });
    expect(state.bookings[0].user_id).toBe(USER_ID);
    expect(state.bookings[0].payment_intent_id).toBe(TX_CODE);
    expect(state.bookingConcessions).toHaveLength(1);
    expect(state.bookingConcessions[0].subtotal_vnd).toBe(158000);

    // Verify S2S headers & Ed25519 JWT sent to Payment API
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toMatch(/\/payments\/create-intent$/);
    expect(init.headers['X-Internal-Api-Key']).toBe(env.INTERNAL_API_KEY);
    const jwt = init.headers.Authorization.replace(/^Bearer /, '');
    const verified = await verifyServiceToken(jwt, {
      publicKey,
      expectedAudience: PAYMENT_SERVICE_TOKEN.AUDIENCE,
      requiredScope: PAYMENT_SERVICE_TOKEN.CREATE_INTENT,
    });
    expect(verified.iss).toBe(PAYMENT_SERVICE_TOKEN.ISSUER);
    expect(verified.exp - verified.iat).toBeLessThanOrEqual(PAYMENT_SERVICE_TOKEN.TTL_SECONDS);
  });

  it('rejects inactive concessions (400) and expired seat holds (409)', async () => {
    const badCombo = await request(app)
      .post('/api/v1/bookings')
      .send({
        holdToken: 'hold-k31-token',
        customerName: 'Khách Hàng',
        customerEmail: 'guest@cinema.vn',
        customerPhone: '0901234567',
        combos: [{ concessionId: CONCESSION_INACTIVE, quantity: 1 }],
      });
    expect(badCombo.status).toBe(400);
    expect(badCombo.body.error.code).toBe('INVALID_CONCESSIONS');

    state.bookings[0].hold_expires_at = new Date(Date.now() - 5000);
    const expiredHold = await request(app)
      .post('/api/v1/bookings')
      .send({
        holdToken: 'hold-k31-token',
        customerName: 'Khách Hàng',
        customerEmail: 'guest@cinema.vn',
        customerPhone: '0901234567',
      });
    expect(expiredHold.status).toBe(409);
    expect(expiredHold.body.error.code).toBe('HOLD_EXPIRED');
    expect(state.bookings[0].status).toBe('expired');
    expect(state.bookingSeats.every((s) => s.status === 'released')).toBe(true);
  });

  it('proxies simulated payment attempts with Ed25519 JWT and enforces ownership on /:bookingId/pay and GET /:bookingId', async () => {
    state.bookings[0].user_id = USER_ID;
    state.bookings[0].payment_intent_id = TX_CODE;

    const otherToken = await signAccessToken({ id: OTHER_USER_ID, role: 'customer', cinema_id: null });

    // IDOR check on GET & POST /pay
    const idorGet = await request(app)
      .get(`/api/v1/bookings/${BOOKING_ID}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(idorGet.status).toBe(404);

    const idorPay = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/pay`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ attemptId: ATTEMPT_ID, method: 'card', outcome: 'succeeded' });
    expect(idorPay.status).toBe(404);

    // Owner reads status via holdToken
    const ownerGet = await request(app)
      .get(`/api/v1/bookings/${BOOKING_ID}?holdToken=hold-k31-token`);
    expect(ownerGet.status).toBe(200);
    expect(ownerGet.body.data).toMatchObject({
      bookingCode: 'CIN2026K31',
      movieTitle: 'Mai',
      seats: ['A1', 'C1'],
      paymentIntentId: TX_CODE,
    });

    // Guest pays using holdToken
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        data: {
          transactionCode: TX_CODE,
          attemptId: ATTEMPT_ID,
          method: 'e_wallet',
          outcome: 'succeeded',
          amountVnd: 190000,
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        },
      }),
    });

    const payRes = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/pay`)
      .send({
        holdToken: 'hold-k31-token',
        attemptId: ATTEMPT_ID,
        method: 'e_wallet',
        outcome: 'succeeded',
      });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.outcome).toBe('succeeded');

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toMatch(new RegExp(`/payments/${TX_CODE}/attempts$`));
    const jwt = init.headers.Authorization.replace(/^Bearer /, '');
    await verifyServiceToken(jwt, {
      publicKey,
      expectedAudience: PAYMENT_SERVICE_TOKEN.AUDIENCE,
      requiredScope: PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT,
    });
  });

  it('returns 503 PAYMENT_SERVICE_UNCONFIGURED when private key is missing', async () => {
    delete process.env.PAYMENT_SERVICE_TOKEN_PRIVATE_KEY;

    const res = await request(app)
      .post('/api/v1/bookings')
      .send({
        holdToken: 'hold-k31-token',
        customerName: 'Trần Trung Kiên',
        customerEmail: 'kien@cinema.vn',
        customerPhone: '0901234567',
      });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('PAYMENT_SERVICE_UNCONFIGURED');
  });
});
