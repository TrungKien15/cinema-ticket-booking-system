import { z } from 'zod';

const bookingId = z.uuid();
const transactionCode = z.uuid();
const amountVnd = z.int().min(1).max(100_000_000);
const expiresAt = z.iso.datetime();

export const PAYMENT_METHODS = ['card', 'bank_transfer', 'e_wallet'];

export const PAYMENT_WEBHOOK_HEADERS = {
  SIGNATURE: 'x-webhook-signature',
  TIMESTAMP: 'x-webhook-timestamp',
  EVENT_ID: 'x-webhook-event-id',
  MAX_CLOCK_SKEW_SECONDS: 300,
};

export const createPaymentIntentSchema = z.strictObject({ bookingId, amountVnd });

export const paymentIntentSchema = z.strictObject({
  bookingId,
  transactionCode,
  amountVnd,
  status: z.literal('pending'),
  expiresAt,
});

export const paymentAttemptParamsSchema = z.object({ transactionCode });

export const createPaymentAttemptSchema = z.strictObject({
  attemptId: z.uuid(),
  method: z.enum(PAYMENT_METHODS),
  outcome: z.enum(['succeeded', 'failed', 'insufficient_funds']),
});

export const paymentAttemptSchema = createPaymentAttemptSchema.extend({
  transactionCode,
  amountVnd,
  expiresAt,
});

export const paymentRefundParamsSchema = z.object({ transactionCode });

export const createPaymentRefundSchema = z.strictObject({
  refundRequestId: z.uuid(),
  amountVnd,
  reason: z.string().trim().min(1).max(255).optional(),
});

export const paymentRefundSchema = z.strictObject({
  refundId: z.uuid(),
  refundRequestId: z.uuid(),
  transactionCode,
  bookingId,
  amountVnd,
  status: z.literal('succeeded'),
  reason: z.string().nullable(),
  refundedAt: z.iso.datetime(),
});

export const paymentWebhookEventSchema = z.strictObject({
  eventId: z.uuid(),
  eventType: z.enum(['payment.succeeded', 'payment.expired']),
  bookingId,
  transactionCode,
  amountVnd,
  method: z.enum(PAYMENT_METHODS).nullable().optional(),
  occurredAt: z.iso.datetime({ offset: true }),
});
