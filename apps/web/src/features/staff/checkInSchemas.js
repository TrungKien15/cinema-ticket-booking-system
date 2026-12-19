import { z } from 'zod';
import { bookingLookupSchema } from '@cinema/shared';

// Contract for POST /staff/check-in. The endpoint is not in services/api yet;
// see the pull request for what the backend needs to provide.

/**
 * A staff check-in request. Scanning a ticket QR supplies the signed
 * verificationToken; typing the booking code by hand leaves it out.
 */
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
