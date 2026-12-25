import { z } from 'zod';
import { bookingLookupSchema } from './booking-lookup.js';
import { paginationSchema } from './common.js';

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

export const staffShowtimesQuerySchema = paginationSchema.extend({
  date: z.iso.date().optional(),
  cinemaId: z.uuid().optional(),
  status: z.enum(['all', 'on_sale', 'started', 'completed', 'cancelled']).default('all'),
  pageSize: z.coerce.number().int().positive().max(100).default(50),
});

export const staffShowtimeAttendeesSchema = z.object({
  showtime: z.object({
    id: z.uuid(),
    movieTitle: z.string().min(1),
    roomName: z.string().min(1),
    startsAt: z.iso.datetime(),
    format: z.enum(['2D', '3D', 'IMAX']),
    status: z.enum(['on_sale', 'started', 'completed', 'cancelled']),
  }),
  summary: z.object({
    ticketsSold: z.int().nonnegative(),
    checkedIn: z.int().nonnegative(),
  }),
  attendees: z.array(
    z.object({
      bookingCode: bookingLookupSchema.shape.bookingCode,
      customerName: z.string(),
      seats: z.array(z.string().min(1)),
      status: z.enum(['confirmed', 'checked_in']),
      checkedInAt: z.iso.datetime().nullable(),
    })
  ),
});
