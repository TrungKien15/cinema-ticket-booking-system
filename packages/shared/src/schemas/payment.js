import { z } from 'zod';

const bookingId = z.uuid();
const transactionCode = z.uuid();
const amountVnd = z.int().min(1).max(100_000_000);
const expiresAt = z.iso.datetime();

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
  method: z.enum(['card', 'bank_transfer', 'e_wallet']),
  outcome: z.enum(['succeeded', 'failed', 'insufficient_funds']),
});

export const paymentAttemptSchema = createPaymentAttemptSchema.extend({
  transactionCode,
  amountVnd,
  expiresAt,
});
