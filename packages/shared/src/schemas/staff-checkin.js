import { z } from 'zod';
import { bookingLookupSchema } from './booking-lookup.js';

export const staffCheckInSchema = z.object({
  bookingCode: bookingLookupSchema.shape.bookingCode,
  verificationToken: z.string().trim().min(1).max(128).optional(),
});

export const staffCheckInResultSchema = z.object({
  bookingCode: bookingLookupSchema.shape.bookingCode,
  customerName: z.string(),
  movieTitle: z.string().min(1),
  cinemaName: z.string().min(1),
  roomName: z.string().min(1),
  startsAt: z.iso.datetime(),
  format: z.enum(['2D', '3D', 'IMAX']),
  seats: z.array(z.string().min(1)),
  status: z.literal('checked_in'),
  checkedInAt: z.iso.datetime(),
});
