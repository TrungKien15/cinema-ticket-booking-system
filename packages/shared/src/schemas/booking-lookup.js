import { z } from 'zod';
import { paginationSchema } from './common.js';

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

export const myBookingsQuerySchema = paginationSchema.extend({
  status: z.enum(['all', 'pending', 'confirmed', 'cancelled', 'checked_in', 'expired']).default('all'),
});

export const myBookingItemSchema = bookingTicketSchema.extend({
  id: z.uuid(),
  movieId: z.uuid(),
  posterUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const adminBookingsQuerySchema = paginationSchema
  .extend({
    status: myBookingsQuerySchema.shape.status,
    cinemaId: z.uuid().optional(),
    showtimeId: z.uuid().optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    q: z.string().trim().max(150).optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: 'Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.',
    path: ['to'],
  });

export const adminBookingItemSchema = myBookingItemSchema.extend({
  customerName: z.string(),
  customerEmail: z.string(),
  customerPhone: z.string(),
});
