import { afterEach, describe, expect, it, vi } from 'vitest';
import { generatePaymentAttemptId, PAYMENT_OUTCOMES, payBooking, getBookingPaymentStatus } from './paymentApi';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('paymentApi (Ng3.2)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('generates valid UUID v4 attemptId values', () => {
    const id1 = generatePaymentAttemptId();
    const id2 = generatePaymentAttemptId();
    expect(id1).toMatch(UUID_V4_REGEX);
    expect(id2).toMatch(UUID_V4_REGEX);
    expect(id1).not.toBe(id2);
  });

  it('supports mock outcomes succeeded, failed, and insufficient_funds cleanly', async () => {
    expect(PAYMENT_OUTCOMES).toEqual(['succeeded', 'failed', 'insufficient_funds']);

    for (const outcome of PAYMENT_OUTCOMES) {
      const res = await payBooking({
        bookingId: 'bk-1',
        holdToken: 'hold-1',
        attemptId: '11111111-1111-4111-8111-111111111111',
        method: 'e_wallet',
        outcome,
        amountVnd: 180000,
        bookingCode: 'CIN1234',
      });

      expect(res.outcome).toBe(outcome);
      expect(res.method).toBe('e_wallet');
      expect(res.bookingCode).toBe('CIN1234');
      expect(res.amountVnd).toBe(180000);
      expect(Date.parse(res.expiresAt)).toBeGreaterThan(Date.now());
    }
  });

  it('resolves confirmed mock status in getBookingPaymentStatus and validates missing bookingId', async () => {
    await expect(getBookingPaymentStatus({ bookingId: '' })).rejects.toThrow(/Thiếu mã đơn đặt vé/i);

    const status = await getBookingPaymentStatus({
      bookingId: 'bk-123',
      bookingCode: 'CIN9999',
    });
    expect(status).toMatchObject({
      bookingId: 'bk-123',
      bookingCode: 'CIN9999',
      status: 'confirmed',
    });
  });

  it('serializes real POST /bookings/:bookingId/pay and GET /bookings/:bookingId calls accurately', async () => {
    vi.doMock('./client', async () => {
      const actual = await vi.importActual('./client');
      return {
        ...actual,
        USE_MOCK: false,
      };
    });

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            bookingId: 'bk-uuid-1',
            bookingCode: 'CINKIEN1',
            transactionCode: 'tx-uuid-1',
            attemptId: '22222222-2222-4222-8222-222222222222',
            method: 'bank_transfer',
            outcome: 'succeeded',
            amountVnd: 220000,
            expiresAt: '2026-12-14T12:00:00.000Z',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            bookingId: 'bk-uuid-1',
            bookingCode: 'CINKIEN1',
            status: 'confirmed',
            totalAmountVnd: 220000,
          },
        }),
      });

    const { payBooking: livePay, getBookingPaymentStatus: liveStatus } = await import('./paymentApi');

    const payRes = await livePay({
      bookingId: 'bk-uuid-1',
      holdToken: 'hold-tok-real',
      attemptId: '22222222-2222-4222-8222-222222222222',
      method: 'bank_transfer',
      outcome: 'succeeded',
      accessToken: 'jwt-abc',
    });

    expect(payRes.transactionCode).toBe('tx-uuid-1');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/\/bookings\/bk-uuid-1\/pay$/),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-abc',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          holdToken: 'hold-tok-real',
          attemptId: '22222222-2222-4222-8222-222222222222',
          method: 'bank_transfer',
          outcome: 'succeeded',
        }),
      })
    );

    const statusRes = await liveStatus({
      bookingId: 'bk-uuid-1',
      holdToken: 'hold-tok-real',
    });

    expect(statusRes.status).toBe('confirmed');
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/\/bookings\/bk-uuid-1\?holdToken=hold-tok-real$/),
      expect.objectContaining({
        cache: 'no-store',
      })
    );
  });
});
