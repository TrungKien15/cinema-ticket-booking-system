import { z } from 'zod';

export const bookingLookupSchema = z.object({
  bookingCode: z.string().trim().min(1, 'Vui lòng nhập mã đặt chỗ.').max(20, 'Mã đặt chỗ tối đa 20 ký tự.'),
});

export const bookingTicketSchema = z.object({
  bookingCode: bookingLookupSchema.shape.bookingCode,
  movieTitle: z.string().min(1),
  cinemaName: z.string().min(1),
  cinemaAddress: z.string(),
  roomName: z.string().min(1),
  startsAt: z.iso.datetime(),
  format: z.enum(['2D', '3D', 'IMAX']),
  status: z.enum(['pending', 'confirmed', 'cancelled', 'checked_in', 'expired']),
  seats: z.array(z.string().min(1)),
  totalAmountVnd: z.int().nonnegative(),
  paidAt: z.iso.datetime().nullable(),
  showtimeCancelled: z.boolean(),
});
