import { describe, expect, it } from 'vitest';
import {
  PAYMENT_WEBHOOK_HEADERS,
  createPaymentIntentSchema,
  holdSeatsSchema,
  paymentIntentSchema,
  paymentWebhookEventSchema,
  releaseSeatsSchema,
} from '../src/index.js';

const bookingId = 'b0000000-0000-4000-8000-000000000001';
const transactionCode = 'a0000000-0000-4000-8000-000000000001';
const eventId = 'e0000000-0000-4000-8000-000000000001';

describe('payment intent schemas', () => {
  it.each([1, 100_000_000])('accepts an amount of %i VND', (amountVnd) => {
    expect(createPaymentIntentSchema.parse({ bookingId, amountVnd })).toEqual({ bookingId, amountVnd });
  });

  it.each([
    [{ bookingId, amountVnd: 0 }],
    [{ bookingId, amountVnd: -10 }],
    [{ bookingId, amountVnd: 12.5 }],
    [{ bookingId, amountVnd: 100_000_001 }],
    [{ bookingId, amountVnd: '95000' }],
    [{ amountVnd: 95000 }],
    [{ bookingId: 'booking-42', amountVnd: 95000 }],
    [{ bookingId, amountVnd: 95000, expiresAt: '2026-12-04T08:15:00.000Z' }],
  ])('rejects invalid or extra input %o', (input) => {
    expect(createPaymentIntentSchema.safeParse(input).success).toBe(false);
  });

  it('validates the intent response shared with Core and the frontend', () => {
    const intent = {
      bookingId,
      transactionCode,
      amountVnd: 95000,
      status: 'pending',
      expiresAt: '2026-12-04T08:15:00.000Z',
    };

    expect(paymentIntentSchema.parse(intent)).toEqual(intent);
    expect(paymentIntentSchema.safeParse({ ...intent, expiresAt: '08:15' }).success).toBe(false);
  });

  it('validates payment webhook events and seat hold contracts', () => {
    expect(PAYMENT_WEBHOOK_HEADERS.MAX_CLOCK_SKEW_SECONDS).toBe(300);

    const event = {
      eventId,
      eventType: 'payment.succeeded',
      bookingId,
      transactionCode,
      amountVnd: 190000,
      method: 'card',
      occurredAt: '2026-12-11T13:50:00.000Z',
    };
    expect(paymentWebhookEventSchema.parse(event)).toEqual(event);
    expect(paymentWebhookEventSchema.safeParse({ ...event, eventType: 'payment.failed' }).success).toBe(false);

    expect(
      holdSeatsSchema.parse({
        showtimeId: bookingId,
        seatIds: [transactionCode],
      })
    ).toEqual({
      showtimeId: bookingId,
      seatIds: [transactionCode],
    });
    expect(() => releaseSeatsSchema.parse({ holdToken: '   ' })).toThrow();
  });
});
