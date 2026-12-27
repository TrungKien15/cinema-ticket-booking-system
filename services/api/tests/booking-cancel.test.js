import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES, sendCancellationSchema } from '@cinema/shared';
import { signAccessToken } from '../src/auth/tokens.js';
import { AppError } from '../src/utils/errors.js';
import { evaluateCancellationPolicy } from '../src/bookings/cancellation-policy.js';

const { state, mockDb, mockPaymentClient } = vi.hoisted(() => {
  const store = {
    bookings: [],
    bookingSeats: [],
    showtimes: [],
    movies: [],
    rooms: [],
    cinemas: [],
    users: [],
  };

  function makeQuery(table) {
    let criteria = {};
    const joins = [];

    const match = (row) =>
      Object.entries(criteria).every(([k, v]) => {
        const bareKey = k.includes('.') ? k.split('.').pop() : k;
        return row[k] === v || row[bareKey] === v;
      });

    const rowsForTable = () => {
      if (table.startsWith('bookings')) return store.bookings;
      if (table.startsWith('booking_seats')) return store.bookingSeats;
      return [];
    };

    const buildJoinedRow = (b) => {
      const st = store.showtimes.find((s) => s.id === b.showtime_id) ?? {};
      const m = store.movies.find((x) => x.id === st.movie_id) ?? {};
      const r = store.rooms.find((x) => x.id === st.room_id) ?? {};
      const c = store.cinemas.find((x) => x.id === b.cinema_id) ?? {};
      const u = store.users.find((x) => x.id === b.user_id) ?? {};
      return {
        ...b,
        showtime_status: st.status,
        showtime_starts_at: st.starts_at,
        movie_title: m.title,
        room_name: r.name,
        cinema_name: c.name,
        account_email: u.email ?? null,
        account_full_name: u.full_name ?? null,
      };
    };

    const builder = {
      join(joinedTable) {
        joins.push(joinedTable);
        return builder;
      },
      leftJoin(joinedTable) {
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
          return buildJoinedRow(found);
        }
        return { ...found };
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
      then(resolve, reject) {
        const result = rowsForTable()
          .filter(match)
          .map((r) => ({ ...r }))
          .sort((a, b) => String(a.seat_code ?? '').localeCompare(String(b.seat_code ?? '')));
        return Promise.resolve(result).then(resolve, reject);
      },
    };

    return builder;
  }

  const dbFn = Object.assign((table) => makeQuery(table), {
    transaction: async (cb) => cb((table) => makeQuery(table)),
  });

  const paymentClient = {
    requestPaymentIntent: vi.fn(),
    submitPaymentAttempt: vi.fn(),
    requestPaymentRefund: vi.fn(),
  };

  return { state: store, mockDb: dbFn, mockPaymentClient: paymentClient };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));
vi.mock('../src/bookings/payment-client.js', () => mockPaymentClient);

const { createApp } = await import('../src/app.js');
const { cancelBookingsOfShowtime } = await import('../src/bookings/booking-cancel.service.js');

const BOOKING_ID = 'b0000000-0000-4000-8000-000000000088';
const SHOWTIME_ID = '66666666-6666-4666-8666-666666666688';
const CINEMA_ID = '11111111-1111-4111-8111-111111111101';
const OTHER_CINEMA_ID = '11111111-1111-4111-8111-111111111102';
const TX_CODE = 'a0000000-0000-4000-8000-000000000088';
const REFUND_ID = 'd0000000-0000-4000-8000-000000000088';
const USER_ID = '22222222-2222-4222-8222-222222222204';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222205';

describe('evaluateCancellationPolicy (Option A)', () => {
  const now = new Date('2026-12-15T10:00:00.000Z');
  const hoursFromNow = (hours) => new Date(now.getTime() + hours * 60 * 60 * 1000);

  it('grants 100% refund when showtime is >= 24 hours away', () => {
    expect(
      evaluateCancellationPolicy({
        bookingStatus: 'confirmed',
        showtimeStatus: 'on_sale',
        showtimeStartsAt: hoursFromNow(24),
        totalAmountVnd: 190_000,
        now,
      })
    ).toEqual({
      eligible: true,
      refundPercentage: 100,
      refundAmountVnd: 190_000,
      policyApplied: 'BEFORE_24H_FULL_REFUND',
    });
  });

  it('grants 50% refund when showtime is between 2 hours and < 24 hours away', () => {
    expect(
      evaluateCancellationPolicy({
        bookingStatus: 'confirmed',
        showtimeStatus: 'on_sale',
        showtimeStartsAt: hoursFromNow(10),
        totalAmountVnd: 195_000,
        now,
      })
    ).toEqual({
      eligible: true,
      refundPercentage: 50,
      refundAmountVnd: 97_500,
      policyApplied: 'BEFORE_2H_PARTIAL_REFUND',
    });

    expect(
      evaluateCancellationPolicy({
        bookingStatus: 'confirmed',
        showtimeStatus: 'on_sale',
        showtimeStartsAt: hoursFromNow(2),
        totalAmountVnd: 95_001,
        now,
      })
    ).toEqual({
      eligible: true,
      refundPercentage: 50,
      refundAmountVnd: 47_501,
      policyApplied: 'BEFORE_2H_PARTIAL_REFUND',
    });
  });

  it('rejects cancellation within 2 hours of showtime', () => {
    expect(
      evaluateCancellationPolicy({
        bookingStatus: 'confirmed',
        showtimeStatus: 'on_sale',
        showtimeStartsAt: hoursFromNow(1.99),
        totalAmountVnd: 190_000,
        now,
      })
    ).toMatchObject({ eligible: false, code: 'CANCELLATION_WINDOW_CLOSED' });
  });

  it('grants 100% refund whenever the showtime itself was cancelled', () => {
    expect(
      evaluateCancellationPolicy({
        bookingStatus: 'confirmed',
        showtimeStatus: 'cancelled',
        showtimeStartsAt: hoursFromNow(0.5),
        totalAmountVnd: 190_000,
        now,
      })
    ).toEqual({
      eligible: true,
      refundPercentage: 100,
      refundAmountVnd: 190_000,
      policyApplied: 'SHOWTIME_CANCELLED_FULL_REFUND',
    });
  });

  it.each([
    ['checked_in', 'on_sale', 'BOOKING_ALREADY_CHECKED_IN'],
    ['cancelled', 'on_sale', 'BOOKING_ALREADY_CANCELLED'],
    ['pending', 'on_sale', 'BOOKING_NOT_CANCELLABLE'],
    ['confirmed', 'started', 'SHOWTIME_NOT_CANCELLABLE'],
    ['confirmed', 'completed', 'SHOWTIME_NOT_CANCELLABLE'],
  ])('rejects bookingStatus=%s and showtimeStatus=%s with %s', (bookingStatus, showtimeStatus, expectedCode) => {
    expect(
      evaluateCancellationPolicy({
        bookingStatus,
        showtimeStatus,
        showtimeStartsAt: hoursFromNow(48),
        totalAmountVnd: 190_000,
        now,
      })
    ).toMatchObject({ eligible: false, code: expectedCode });
  });
});

describe('Booking Cancellation & Refund HTTP Endpoints (N3.1)', () => {
  let app;
  let fetchSpy;

  beforeEach(() => {
    app = createApp({ enableRateLimit: false });
    state.cinemas = [{ id: CINEMA_ID, name: 'CinemaHub Nguyễn Văn Cừ' }];
    state.rooms = [{ id: '33333333-3333-4333-8333-333333333301', name: 'Phòng 01' }];
    state.movies = [{ id: '55555555-5555-4555-8555-555555555501', title: 'Mai' }];
    state.users = [{ id: USER_ID, email: 'customer@cinema.vn', full_name: 'Nguyễn Khách' }];
    state.showtimes = [
      {
        id: SHOWTIME_ID,
        movie_id: '55555555-5555-4555-8555-555555555501',
        room_id: '33333333-3333-4333-8333-333333333301',
        status: 'on_sale',
        starts_at: new Date(Date.now() + 48 * 3_600_000),
      },
    ];
    state.bookings = [
      {
        id: BOOKING_ID,
        booking_code: 'CIN2026N31',
        hold_token: 'hold-n31-token',
        showtime_id: SHOWTIME_ID,
        cinema_id: CINEMA_ID,
        user_id: USER_ID,
        customer_name: 'Nguyễn Văn Nhật',
        customer_email: 'nhat@cinema.vn',
        total_amount_vnd: 200_000,
        status: 'confirmed',
        payment_intent_id: TX_CODE,
        cancelled_at: null,
      },
    ];
    state.bookingSeats = [
      { id: 's1', booking_id: BOOKING_ID, seat_code: 'B2', status: 'booked' },
      { id: 's2', booking_id: BOOKING_ID, seat_code: 'B1', status: 'booked' },
    ];

    mockPaymentClient.requestPaymentRefund.mockReset();
    mockPaymentClient.requestPaymentRefund.mockResolvedValue({
      refundId: REFUND_ID,
      refundRequestId: BOOKING_ID,
      transactionCode: TX_CODE,
      bookingId: BOOKING_ID,
      amountVnd: 200_000,
      status: 'succeeded',
      reason: 'Thay đổi kế hoạch',
      refundedAt: new Date().toISOString(),
    });

    fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { messageId: 'msg-cancel-1' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('refunds and emails every paid ticket when the cinema cancels the showtime', async () => {
    state.showtimes[0].status = 'cancelled';
    state.showtimes[0].starts_at = new Date(Date.now() + 60_000);
    const failing = { ...state.bookings[0], id: 'b0000000-0000-4000-8000-000000000089', booking_code: 'CINNOPAY', payment_intent_id: null };
    const pending = { ...state.bookings[0], id: 'b0000000-0000-4000-8000-000000000090', booking_code: 'CINPENDING', status: 'pending' };
    state.bookings.unshift(failing, pending);

    await cancelBookingsOfShowtime(SHOWTIME_ID);

    expect(mockPaymentClient.requestPaymentRefund).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ transactionCode: TX_CODE, amountVnd: 200_000, reason: 'Rạp hủy suất chiếu' })
    );
    // One ticket that cannot be refunded does not stop the others.
    expect(state.bookings.map((booking) => booking.status)).toEqual(['confirmed', 'pending', 'cancelled']);
    expect(sendCancellationSchema.parse(JSON.parse(fetchSpy.mock.calls[0][1].body))).toMatchObject({
      bookingCode: 'CIN2026N31', recipientEmail: 'nhat@cinema.vn', refundPercentage: 100, reason: 'Rạp hủy suất chiếu',
    });
  });

  it('allows owning customer to cancel >= 24h before showtime with 100% refund and notification', async () => {
    const token = await signAccessToken({ id: USER_ID, role: ROLES.CUSTOMER, cinemaId: null });
    const response = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Request-Id', 'req-cancel-1')
      .send({ reason: 'Thay đổi kế hoạch' });

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      bookingId: BOOKING_ID,
      bookingCode: 'CIN2026N31',
      status: 'cancelled',
      refundPercentage: 100,
      refundAmountVnd: 200_000,
      refundId: REFUND_ID,
      policyApplied: 'BEFORE_24H_FULL_REFUND',
    });

    expect(mockPaymentClient.requestPaymentRefund).toHaveBeenCalledWith({
      transactionCode: TX_CODE,
      refundRequestId: BOOKING_ID,
      amountVnd: 200_000,
      reason: 'Thay đổi kế hoạch',
      requestId: 'req-cancel-1',
    });

    expect(state.bookings[0].status).toBe('cancelled');
    expect(state.bookings[0].cancelled_at).toBeInstanceOf(Date);
    expect(state.bookingSeats.every((seat) => seat.status === 'released')).toBe(true);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [notifyUrl, notifyInit] = fetchSpy.mock.calls[0];
    expect(notifyUrl).toMatch(/\/notifications\/send-cancellation$/);
    expect(notifyInit.headers['X-Internal-Api-Key']).toBeTruthy();
    const notifyPayload = sendCancellationSchema.parse(JSON.parse(notifyInit.body));
    expect(notifyPayload).toMatchObject({
      bookingId: BOOKING_ID,
      bookingCode: 'CIN2026N31',
      recipientEmail: 'nhat@cinema.vn',
      seatCodes: ['B1', 'B2'],
      refundAmountVnd: 200_000,
      refundPercentage: 100,
    });
  });

  it('allows guest cancellation by bookingCode and email within 2h-24h for 50% refund', async () => {
    state.showtimes[0].starts_at = new Date(Date.now() + 6 * 3_600_000);
    mockPaymentClient.requestPaymentRefund.mockResolvedValueOnce({
      refundId: REFUND_ID,
      refundRequestId: BOOKING_ID,
      transactionCode: TX_CODE,
      bookingId: BOOKING_ID,
      amountVnd: 100_000,
      status: 'succeeded',
      reason: null,
      refundedAt: new Date().toISOString(),
    });

    const response = await request(app)
      .post('/api/v1/bookings/cancel-by-code')
      .send({ bookingCode: 'CIN2026N31', customerEmail: 'NHAT@CINEMA.VN' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'cancelled',
      refundPercentage: 50,
      refundAmountVnd: 100_000,
      policyApplied: 'BEFORE_2H_PARTIAL_REFUND',
    });
    expect(mockPaymentClient.requestPaymentRefund).toHaveBeenCalledWith(
      expect.objectContaining({ amountVnd: 100_000 })
    );
    expect(state.bookingSeats.every((seat) => seat.status === 'released')).toBe(true);
  });

  it('allows guest holdToken and cinema manager / admin to cancel', async () => {
    const guestRes = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('x-hold-token', 'hold-n31-token')
      .send({});
    expect(guestRes.status).toBe(200);

    state.bookings[0].status = 'confirmed';
    state.bookingSeats.forEach((s) => {
      s.status = 'booked';
    });
    const managerToken = await signAccessToken({ id: OTHER_USER_ID, role: ROLES.MANAGER, cinema_id: CINEMA_ID });
    const managerRes = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({});
    expect(managerRes.status).toBe(200);

    state.bookings[0].status = 'confirmed';
    state.bookingSeats.forEach((s) => {
      s.status = 'booked';
    });
    const adminToken = await signAccessToken({ id: OTHER_USER_ID, role: ROLES.ADMIN, cinema_id: null });
    const adminRes = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(adminRes.status).toBe(200);
  });

  it('returns 404 anti-IDOR for non-owner, wrong email, staff, and other-cinema manager', async () => {
    const otherUserToken = await signAccessToken({ id: OTHER_USER_ID, role: ROLES.CUSTOMER, cinema_id: null });
    const staffToken = await signAccessToken({ id: OTHER_USER_ID, role: ROLES.STAFF, cinema_id: CINEMA_ID });
    const otherManagerToken = await signAccessToken({
      id: OTHER_USER_ID,
      role: ROLES.MANAGER,
      cinema_id: OTHER_CINEMA_ID,
    });

    expect(
      (
        await request(app)
          .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
          .set('Authorization', `Bearer ${otherUserToken}`)
          .send({})
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
          .set('Authorization', `Bearer ${staffToken}`)
          .send({})
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
          .set('Authorization', `Bearer ${otherManagerToken}`)
          .send({})
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .post('/api/v1/bookings/cancel-by-code')
          .send({ bookingCode: 'CIN2026N31', customerEmail: 'wrong@cinema.vn' })
      ).status
    ).toBe(404);

    expect(mockPaymentClient.requestPaymentRefund).not.toHaveBeenCalled();
    expect(state.bookings[0].status).toBe('confirmed');
  });

  it('rejects policy violations and validation errors without calling Payment API', async () => {
    state.showtimes[0].starts_at = new Date(Date.now() + 60 * 60 * 1000);
    const token = await signAccessToken({ id: USER_ID, role: ROLES.CUSTOMER, cinemaId: null });

    const tooLate = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(tooLate.status).toBe(409);
    expect(tooLate.body.error.code).toBe('CANCELLATION_WINDOW_CLOSED');

    const badBody = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: '   ' });
    expect(badBody.status).toBe(422);

    const badGuestBody = await request(app)
      .post('/api/v1/bookings/cancel-by-code')
      .send({ bookingCode: 'CIN2026N31', customerEmail: 'not-email' });
    expect(badGuestBody.status).toBe(422);

    const badUuid = await request(app)
      .post('/api/v1/bookings/not-a-uuid/cancel')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(badUuid.status).toBe(404);

    expect(mockPaymentClient.requestPaymentRefund).not.toHaveBeenCalled();
  });

  it('completes cancellation fail-safely when Notification API fails', async () => {
    fetchSpy.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const token = await signAccessToken({ id: USER_ID, role: ROLES.CUSTOMER, cinemaId: null });

    const response = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(200);
    expect(state.bookings[0].status).toBe('cancelled');
    expect(state.bookingSeats.every((seat) => seat.status === 'released')).toBe(true);
  });

  it('leaves booking confirmed and seats booked when Payment API refund fails', async () => {
    mockPaymentClient.requestPaymentRefund.mockRejectedValueOnce(
      new AppError(502, 'PAYMENT_SERVICE_UNAVAILABLE', 'Không thể kết nối tới cổng thanh toán')
    );
    const token = await signAccessToken({ id: USER_ID, role: ROLES.CUSTOMER, cinemaId: null });

    const response = await request(app)
      .post(`/api/v1/bookings/${BOOKING_ID}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('PAYMENT_SERVICE_UNAVAILABLE');
    expect(state.bookings[0].status).toBe('confirmed');
    expect(state.bookingSeats.every((seat) => seat.status === 'booked')).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('documents both cancellation routes in OpenAPI 3.1', async () => {
    const response = await request(app).get('/openapi.json');
    expect(response.status).toBe(200);
    expect(response.body.paths['/bookings/{bookingId}/cancel']?.post).toBeDefined();
    expect(response.body.paths['/bookings/cancel-by-code']?.post).toBeDefined();
  });
});
