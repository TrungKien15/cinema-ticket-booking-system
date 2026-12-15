import { z } from 'zod';

const label = z.string().trim().min(1);

export const ticketQrSchema = z.object({
  bookingCode: label.max(20),
  verificationToken: z.string().min(1).refine((token) => token.trim() === token, {
    message: 'Ticket verification token must not have surrounding whitespace',
  }),
});

export const ticketEmailDetailsSchema = z.object({
  cinemaName: label,
  movieTitle: label,
  showtimeStartsAt: z.iso.datetime({ offset: true }),
  roomName: label,
  seatCodes: z.array(label).min(1),
  combos: z.array(z.object({
    name: label,
    quantity: z.number().int().positive(),
  })).default([]),
  customerName: z.string().trim().nullish(),
  customerEmail: z.string().trim().pipe(z.union([z.literal(''), z.email()])).nullish(),
  notes: z.string().trim().nullish(),
});

export const sendTicketSchema = ticketEmailDetailsSchema.omit({ customerEmail: true }).extend({
  ...ticketQrSchema.shape,
  verificationToken: ticketQrSchema.shape.verificationToken.max(512).regex(/^[A-Za-z0-9._~-]+$/),
  bookingId: z.uuid(),
  recipientEmail: z.string().trim().max(254).pipe(z.email()),
});

export const sendCancellationSchema = z.strictObject({
  bookingId: z.uuid(),
  bookingCode: label.max(20),
  recipientEmail: z.string().trim().max(254).pipe(z.email()),
  customerName: z.string().trim().nullish(),
  cinemaName: label,
  movieTitle: label,
  roomName: label,
  showtimeStartsAt: z.iso.datetime({ offset: true }),
  seatCodes: z.array(label).min(1),
  totalAmountVnd: z.int().nonnegative(),
  refundAmountVnd: z.int().nonnegative(),
  refundPercentage: z.int().min(0).max(100),
  cancelledAt: z.iso.datetime({ offset: true }),
  reason: z.string().trim().max(255).nullish(),
});
