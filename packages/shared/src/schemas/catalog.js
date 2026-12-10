import { z } from 'zod';
import { paginationSchema } from './common.js';

export const MOVIE_STATUSES = ['coming_soon', 'now_showing', 'ended'];
export const AGE_RATINGS = ['P', 'K', 'T13', 'T16', 'T18'];
export const ROOM_FORMATS = ['2D', '3D', 'IMAX'];
export const SEAT_TYPES_LIST = ['standard', 'vip', 'couple'];
export const SHOWTIME_STATUSES = ['on_sale', 'started', 'completed', 'cancelled'];
export const TIME_SLOTS = ['morning', 'afternoon', 'evening', 'late'];

export const cinemaCreateSchema = z.object({
  name: z.string().trim().min(2).max(150),
  slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9-]+$/).optional(),
  address: z.string().trim().min(5).max(255),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(8).max(20).optional(),
  isActive: z.boolean().default(true),
});

export const cinemaUpdateSchema = cinemaCreateSchema.partial();

export const cinemaQuerySchema = paginationSchema.extend({
  city: z.string().trim().max(100).optional(),
  includeInactive: z.coerce.boolean().default(false),
});

export const roomCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  format: z.enum(ROOM_FORMATS).default('2D'),
  totalRows: z.coerce.number().int().min(1).max(26),
  totalCols: z.coerce.number().int().min(1).max(30),
  isActive: z.boolean().default(true),
});

export const roomUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  format: z.enum(ROOM_FORMATS).optional(),
  isActive: z.boolean().optional(),
});

export const seatLayoutUpdateSchema = z.object({
  seats: z
    .array(
      z.object({
        seatCode: z.string().trim().min(2).max(10),
        seatType: z.enum(SEAT_TYPES_LIST),
        isActive: z.boolean().default(true),
      })
    )
    .min(1)
    .max(500),
});

export const movieCreateSchema = z.object({
  title: z.string().trim().min(1).max(255),
  slug: z.string().trim().min(1).max(260).regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().trim().max(5000).optional(),
  durationMinutes: z.coerce.number().int().min(1).max(600),
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ageRating: z.enum(AGE_RATINGS).default('P'),
  posterUrl: z.string().url().max(500).optional(),
  trailerUrl: z.string().url().max(500).optional(),
  director: z.string().trim().max(150).optional(),
  cast: z.string().trim().max(1000).optional(),
  status: z.enum(MOVIE_STATUSES).default('now_showing'),
  genreIds: z.array(z.string().uuid()).default([]),
});

export const movieUpdateSchema = movieCreateSchema.partial();

export const movieQuerySchema = paginationSchema.extend({
  status: z.enum(['all', 'upcoming', ...MOVIE_STATUSES]).default('all'),
  q: z.string().trim().max(150).optional(),
  sortBy: z.enum(['release_date', 'title', 'created_at']).default('release_date'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const movieSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(20).default(6),
});

export const showtimeQuerySchema = paginationSchema.extend({
  movieId: z.string().uuid().optional(),
  cinemaId: z.string().uuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  format: z.enum(ROOM_FORMATS).optional(),
  slot: z.enum(TIME_SLOTS).optional(),
  status: z.enum(['all', ...SHOWTIME_STATUSES]).default('on_sale'),
});

export const showtimeCreateSchema = z
  .object({
    movieId: z.string().uuid(),
    cinemaId: z.string().uuid(),
    roomId: z.string().uuid(),
    format: z.enum(ROOM_FORMATS).optional(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }).optional(),
    basePriceVnd: z.coerce.number().int().min(1000).max(10_000_000),
    status: z.enum(SHOWTIME_STATUSES).default('on_sale'),
  });

export const showtimeUpdateSchema = z.object({
  startsAt: z.iso.datetime({ offset: true }).optional(),
  endsAt: z.iso.datetime({ offset: true }).optional(),
  basePriceVnd: z.coerce.number().int().min(1000).max(10_000_000).optional(),
  status: z.enum(SHOWTIME_STATUSES).optional(),
});
