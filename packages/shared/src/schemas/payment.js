import { z } from 'zod';

const bookingId = z.uuid();
const amountVnd = z.int().min(1).max(100_000_000);

export const createPaymentIntentSchema = z.strictObject({ bookingId, amountVnd });

export const paymentIntentSchema = z.strictObject({
  bookingId,
  transactionCode: z.uuid(),
  amountVnd,
  status: z.literal('pending'),
  expiresAt: z.iso.datetime(),
});
