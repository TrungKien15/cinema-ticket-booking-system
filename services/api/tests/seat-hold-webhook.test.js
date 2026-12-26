import { generateKeyPairSync } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PAYMENT_WEBHOOK_HEADERS } from '@cinema/shared';
import {
  computeWebhookSignature,
  requireInternalApiKey,
  signServiceToken,
  verifyServiceToken,
} from '../src/middlewares/internal-auth.js';
import { env } from '../src/config/env.js';

const { state, mockDb, findBookingTicketForDelivery } = vi.hoisted(() => {
  const store = {
    showtime: null,
    seats: [],
    pricingRules: [],
    bookings: [],
    bookingSeats: [],
    processedEvents: new Map(),
    simulateDuplicateSeatError: false,
  };

  function makeQuery(table) {
    let criteria = {};
    let inChecks = [];
    let notNullCols = [];
    let hasLteHoldExpires = false;

    const match = (row) => {
      const cOk = Object.entries(criteria).every(([k, v]) => row[k] === v);
      const inOk = inChecks.every(([col, vals]) => vals.includes(row[col]));
      const nnOk = notNullCols.every((col) => row[col] != null);
      const expOk =
        !hasLteHoldExpires ||
        (row.hold_expires_at && new Date(row.hold_expires_at).getTime() <= Date.now());
      return cOk && inOk && nnOk && expOk;
    };

    const builder = {
      where(arg1, arg2, arg3) {
        if (typeof arg1 === 'object' && arg1 !== null) {
          criteria = { ...criteria, ...arg1 };
        } else if (typeof arg1 === 'string' && arg3 !== undefined) {
          if (arg1 === 'hold_expires_at' && arg2 === '<=') hasLteHoldExpires = true;
        } else if (typeof arg1 === 'string' && arg2 !== undefined) {
          criteria[arg1] = arg2;
        }
        return builder;
      },
      whereIn(col, vals) {
        inChecks.push([col, vals]);
        return builder;
      },
      whereNotNull(col) {
        notNullCols.push(col);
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
        if (table === 'showtimes') return store.showtime ? { ...store.showtime } : undefined;
        if (table === 'bookings') {
          const found = store.bookings.find(match);
          return found ? { ...found } : undefined;
        }
        if (table === 'processed_webhook_events') return [...store.processedEvents.values()].find(match);
        return undefined;
      },
      insert(payload) {
        if (table === 'processed_webhook_events') {
          const id = payload.event_id;
          const already = store.processedEvents.has(id);
          if (!already) store.processedEvents.set(id, { ...payload });
          return {
            onConflict: () => ({
              ignore: () => ({
                returning: async () => (already ? [] : [{ event_id: id }]),
              }),
            }),
          };
        }

        if (table === 'booking_seats') {
          if (store.simulateDuplicateSeatError) {
            const err = new Error('duplicate key value violates unique constraint');
            err.code = '23505';
            return Promise.reject(err);
          }
          const rows = Array.isArray(payload) ? payload : [payload];
          rows.forEach((r, idx) => store.bookingSeats.push({ id: `bs-${store.bookingSeats.length + idx + 1}`, ...r }));
          return Promise.resolve(rows);
        }

        if (table === 'bookings') {
          const row = {
            id: payload.id || `b0000000-0000-4000-8000-00000000000${store.bookings.length + 1}`,
            ...payload,
          };
          store.bookings.push(row);
          return {
            returning: async () => [{ ...row }],
          };
        }

        return Promise.resolve([]);
      },
      async update(fields) {
        if (table === 'processed_webhook_events') {
          const event = [...store.processedEvents.values()].find(match);
          if (!event) return 0;
          Object.assign(event, fields);
          return 1;
        }
        if (table === 'bookings') {
          let count = 0;
          for (const b of store.bookings) {
            if (match(b)) {
              Object.assign(b, fields);
              count += 1;
            }
          }
          return count;
        }
        if (table === 'booking_seats') {
          let count = 0;
          for (const bs of store.bookingSeats) {
            if (match(bs)) {
              Object.assign(bs, fields);
              count += 1;
            }
          }
          return count;
        }
        return 0;
      },
      then(resolve, reject) {
        if (table === 'seats') {
          return Promise.resolve(store.seats.filter(match)).then(resolve, reject);
        }
        if (table === 'pricing_rules') {
          return Promise.resolve(store.pricingRules.filter(match)).then(resolve, reject);
        }
        if (table === 'bookings') {
          return Promise.resolve(store.bookings.filter(match)).then(resolve, reject);
        }
        return Promise.resolve([]).then(resolve, reject);
      },
    };
    return builder;
  }

  const dbFn = Object.assign((table) => makeQuery(table), {
    transaction: async (cb) => cb((table) => makeQuery(table)),
  });

  return { state: store, mockDb: dbFn, findBookingTicketForDelivery: vi.fn() };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));
vi.mock('../src/bookings/booking-cancel.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  cancelBookingOfCancelledShowtime: vi.fn(async () => {}),
}));
vi.mock('../src/bookings/booking-lookup.service.js', async (importOriginal) => ({
  ...await importOriginal(),
  findBookingTicketForDelivery,
}));

const { createApp } = await import('../src/app.js');

const SHOWTIME_ID = '66666666-6666-4666-8666-666666666601';
const SEAT_1 = '77777777-7777-4777-8777-777777777701';
const SEAT_2 = '77777777-7777-4777-8777-777777777702';
const BOOKING_ID = 'b0000000-0000-4000-8000-000000000001';
const TX_CODE = 'a0000000-0000-4000-8000-000000000001';
const EVENT_ID = 'e0000000-0000-4000-8000-000000000001';

describe('Seat Hold & Release API (K2.3)', () => {
  let app;

  beforeEach(() => {
    app = createApp({ enableRateLimit: false });
    state.showtime = {
      id: SHOWTIME_ID,
      cinema_id: '11111111-1111-4111-8111-111111111101',
      room_id: '33333333-3333-4333-8333-333333333301',
      format: '2D',
      starts_at: new Date(Date.now() + 3_600_000),
      base_price_vnd: 95000,
      status: 'on_sale',
    };
    state.seats = [
      { id: SEAT_1, room_id: state.showtime.room_id, seat_code: 'A1', seat_type: 'standard', is_active: true },
      { id: SEAT_2, room_id: state.showtime.room_id, seat_code: 'C1', seat_type: 'vip', is_active: true },
    ];
    state.pricingRules = [
      { format: '2D', seat_type: 'standard', day_type: 'weekday', is_active: true, price_vnd: 85000 },
      { format: '2D', seat_type: 'vip', day_type: 'weekday', is_active: true, price_vnd: 105000 },
      { format: '2D', seat_type: 'standard', day_type: 'weekend', is_active: true, price_vnd: 95000 },
      { format: '2D', seat_type: 'vip', day_type: 'weekend', is_active: true, price_vnd: 120000 },
    ];
    state.bookings = [];
    state.bookingSeats = [];
    state.processedEvents = new Map();
    state.simulateDuplicateSeatError = false;
  });

  it('holds seats for 10 minutes, updates hold with holdToken, and releases on /bookings/release', async () => {
    const holdRes = await request(app)
      .post('/api/v1/bookings/hold')
      .send({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_1, SEAT_2] });

    expect(holdRes.status).toBe(200);
    expect(holdRes.body.data.holdToken).toEqual(expect.any(String));
    expect(holdRes.body.data.heldSeatIds).toEqual([SEAT_1, SEAT_2]);
    expect(holdRes.body.data.totalSeatAmountVnd).toBeGreaterThan(0);

    const { holdToken } = holdRes.body.data;

    // Update existing hold to 1 seat
    const updateHold = await request(app)
      .post('/api/v1/bookings/hold')
      .send({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_1], holdToken });
    expect(updateHold.status).toBe(200);
    expect(updateHold.body.data.heldSeatIds).toEqual([SEAT_1]);

    // Release seats
    const releaseRes = await request(app)
      .post('/api/v1/bookings/release')
      .send({ showtimeId: SHOWTIME_ID, holdToken });
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.data.released).toBe(true);
    expect(state.bookings[0].status).toBe('expired');
  });

  it('returns 409 SEAT_CONFLICT on concurrent PostgreSQL unique constraint collision (23505)', async () => {
    state.simulateDuplicateSeatError = true;
    const res = await request(app)
      .post('/api/v1/bookings/hold')
      .send({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_1] });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEAT_CONFLICT');
  });
});

describe('Payment Webhook Security, Idempotency & Server-to-Server Auth (K2.4)', () => {
  let app;

  beforeEach(() => {
    findBookingTicketForDelivery.mockReset();
    app = createApp({ enableRateLimit: false });
    state.bookings = [
      {
        id: BOOKING_ID,
        booking_code: 'CIN2026TEST',
        customer_email: 'guest@cinema.vn',
        total_amount_vnd: 190000,
        status: 'pending',
        hold_expires_at: new Date(Date.now() + 600_000),
      },
    ];
    state.bookingSeats = [
      { id: 'bs-1', booking_id: BOOKING_ID, seat_id: SEAT_1, status: 'held' },
    ];
    state.processedEvents = new Map();
  });

  function sendSignedWebhook(payload, { timestampOffsetSec = 0, signatureOverride = null, eventIdHeader = null } = {}) {
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000) + timestampOffsetSec);
    const signature = signatureOverride ?? computeWebhookSignature(timestamp, rawBody, env.WEBHOOK_HMAC_SECRET);

    return request(app)
      .post('/api/v1/webhooks/payment')
      .set('Content-Type', 'application/json')
      .set(PAYMENT_WEBHOOK_HEADERS.TIMESTAMP, timestamp)
      .set(PAYMENT_WEBHOOK_HEADERS.SIGNATURE, signature)
      .set(PAYMENT_WEBHOOK_HEADERS.EVENT_ID, eventIdHeader ?? payload.eventId)
      .send(rawBody);
  }

  it('processes valid payment.succeeded webhook and returns idempotent 200 on retry', async () => {
    const payload = {
      eventId: EVENT_ID,
      eventType: 'payment.succeeded',
      bookingId: BOOKING_ID,
      transactionCode: TX_CODE,
      amountVnd: 190000,
      method: 'card',
      occurredAt: new Date().toISOString(),
    };

    const ticket = {
      bookingId: BOOKING_ID,
      bookingCode: 'CIN2026TEST',
      recipientEmail: 'guest@cinema.vn',
      customerName: 'Khách thử',
      cinemaName: 'CinemaHub',
      movieTitle: 'Mưa Đỏ',
      roomName: 'Phòng 02',
      showtimeStartsAt: '2026-12-14T12:30:00Z',
      seatCodes: ['A1'],
      combos: [{ name: 'Combo bắp nước', quantity: 2 }],
    };
    findBookingTicketForDelivery.mockImplementation(async () => {
      expect(state.bookings[0].status).toBe('confirmed');
      expect(state.bookingSeats[0].status).toBe('booked');
      return ticket;
    });
    const notify = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true });
    try {
      const res = await sendSignedWebhook(payload);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ received: true, duplicate: false });
      expect(findBookingTicketForDelivery).toHaveBeenCalledWith(BOOKING_ID);
      expect(notify).toHaveBeenCalledWith(
        `${env.NOTIFICATION_API_URL}/notifications/send-ticket`,
        expect.objectContaining({ headers: expect.objectContaining({ 'X-Internal-Api-Key': env.INTERNAL_API_KEY }) }),
      );
      expect(JSON.parse(notify.mock.calls[0][1].body)).toEqual({
        ...ticket, verificationToken: expect.stringMatching(/^[\w-]{43}$/),
      });

      const retry = await sendSignedWebhook(payload);
      expect(retry.status).toBe(200);
      expect(retry.body.data).toEqual({ received: true, duplicate: true });
      expect(notify).toHaveBeenCalledTimes(1);
    } finally {
      notify.mockRestore();
    }
  });

  it('refunds instead of issuing a ticket when the showtime was cancelled during payment', async () => {
    state.showtime.status = 'cancelled';
    const { cancelBookingOfCancelledShowtime } = await import('../src/bookings/booking-cancel.service.js');
    findBookingTicketForDelivery.mockClear();
    const res = await sendSignedWebhook({
      eventId: EVENT_ID, eventType: 'payment.succeeded', bookingId: BOOKING_ID, transactionCode: TX_CODE,
      amountVnd: 190000, method: 'card', occurredAt: new Date().toISOString(),
    });
    expect(res.status).toBe(200);
    expect(state.bookings[0].status).toBe('confirmed');
    expect(cancelBookingOfCancelledShowtime).toHaveBeenCalledExactlyOnceWith(BOOKING_ID);
    expect(findBookingTicketForDelivery).not.toHaveBeenCalled();
  });

  it.each(['expired', 'pending'])('records late payment for a %s booking whose seats were released', async (status) => {
    state.bookings[0].status = status;
    state.bookingSeats[0].status = 'released';
    state.bookingSeats.push({ id: 'bs-next', booking_id: 'replacement-booking', seat_id: SEAT_1, status: 'held' });
    const payload = {
      eventId: EVENT_ID,
      eventType: 'payment.succeeded',
      bookingId: BOOKING_ID,
      transactionCode: TX_CODE,
      amountVnd: 190000,
      method: 'card',
      occurredAt: new Date().toISOString(),
    };
    const notify = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true });

    try {
      const response = await sendSignedWebhook(payload);
      expect(response.status).toBe(200);
      expect(response.body.data).toEqual({ received: true, duplicate: false, reconciliationRequired: true });
      expect(state.bookings[0].status).toBe(status);
      expect(state.bookingSeats.map((seat) => seat.status)).toEqual(['released', 'held']);
      expect(state.processedEvents.get(EVENT_ID)).toMatchObject({
        booking_id: BOOKING_ID,
        transaction_code: TX_CODE,
        reconciliation_reason: 'SEAT_HOLD_UNAVAILABLE',
        reconciliation_amount_vnd: 190000,
      });

      const retry = await sendSignedWebhook(payload);
      expect(retry.status).toBe(200);
      expect(retry.body.data).toEqual({ received: true, duplicate: true, reconciliationRequired: true });
      expect(state.processedEvents.size).toBe(1);
      expect(notify).not.toHaveBeenCalled();
    } finally {
      notify.mockRestore();
    }
  });

  it('rejects invalid HMAC signature (401) and expired timestamp > 5 minutes (401)', async () => {
    const payload = {
      eventId: EVENT_ID,
      eventType: 'payment.succeeded',
      bookingId: BOOKING_ID,
      transactionCode: TX_CODE,
      amountVnd: 190000,
      method: 'e_wallet',
      occurredAt: new Date().toISOString(),
    };

    const badSig = await sendSignedWebhook(payload, { signatureOverride: 'a'.repeat(64) });
    expect(badSig.status).toBe(401);
    expect(badSig.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const expired = await sendSignedWebhook(payload, { timestampOffsetSec: -305 });
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('EXPIRED_WEBHOOK_TIMESTAMP');
  });

  it('handles payment.expired webhook by releasing held seats and expiring booking', async () => {
    const payload = {
      eventId: EVENT_ID,
      eventType: 'payment.expired',
      bookingId: BOOKING_ID,
      transactionCode: TX_CODE,
      amountVnd: 190000,
      method: null,
      occurredAt: new Date().toISOString(),
    };

    const res = await sendSignedWebhook(payload);
    expect(res.status).toBe(200);
    expect(state.bookings[0].status).toBe('expired');
    expect(state.bookingSeats[0].status).toBe('released');
  });

  it('enforces timing-safe Internal API Key and Ed25519 service tokens (aud, scope, 60s)', async () => {
    const nextWrong = vi.fn();
    requireInternalApiKey({ get: () => 'wrong-key' }, {}, nextWrong);
    expect(nextWrong.mock.calls[0][0]).toMatchObject({ status: 401 });

    const nextValid = vi.fn();
    requireInternalApiKey({ get: () => env.INTERNAL_API_KEY }, {}, nextValid);
    expect(nextValid).toHaveBeenCalledWith();

    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const token = await signServiceToken({
      privateKey,
      audience: 'notification-api',
      scope: 'tickets:send',
    });

    const verified = await verifyServiceToken(token, {
      publicKey,
      expectedAudience: 'notification-api',
      requiredScope: 'tickets:send',
    });
    expect(verified.aud).toBe('notification-api');

    await expect(
      verifyServiceToken(token, {
        publicKey,
        expectedAudience: 'payment-api',
        requiredScope: 'tickets:send',
      })
    ).rejects.toThrow();

    await expect(
      verifyServiceToken(token, {
        publicKey,
        expectedAudience: 'notification-api',
        requiredScope: 'admin:write',
      })
    ).rejects.toMatchObject({ status: 403, code: 'INSUFFICIENT_SERVICE_SCOPE' });
  });
});
