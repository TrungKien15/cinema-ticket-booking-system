import { z } from 'zod';

export const CANCELLATION_POLICIES = [
  'SHOWTIME_CANCELLED_FULL_REFUND',
  'BEFORE_24H_FULL_REFUND',
  'BEFORE_2H_PARTIAL_REFUND',
];

export const cancelBookingSchema = z.strictObject({
  reason: z.string().trim().min(1).max(255).optional(),
});

export const cancelBookingByCodeSchema = z.strictObject({
  bookingCode: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập mã đặt chỗ.')
    .max(20, 'Mã đặt chỗ tối đa 20 ký tự.'),
  customerEmail: z.string().trim().max(254).pipe(z.email('Email không hợp lệ.')),
  reason: z.string().trim().min(1).max(255).optional(),
});

export const cancelBookingResponseSchema = z.strictObject({
  bookingId: z.uuid(),
  bookingCode: z.string().min(1),
  status: z.literal('cancelled'),
  refundPercentage: z.union([z.literal(50), z.literal(100)]),
  refundAmountVnd: z.int().min(1).max(100_000_000),
  refundId: z.uuid(),
  cancelledAt: z.iso.datetime(),
  policyApplied: z.enum(CANCELLATION_POLICIES),
});
