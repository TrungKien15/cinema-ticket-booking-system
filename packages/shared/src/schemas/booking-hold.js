import { z } from 'zod';

export const MAX_SEATS_PER_BOOKING = 8;

export const holdSeatsSchema = z.object({
  showtimeId: z.string().uuid(),
  seatIds: z.array(z.string().uuid()).min(1).max(MAX_SEATS_PER_BOOKING),
  holdToken: z.string().trim().min(1).max(64).optional(),
});

export const releaseSeatsSchema = z.object({
  showtimeId: z.string().uuid().optional(),
  holdToken: z.string().trim().min(1).max(64),
});
