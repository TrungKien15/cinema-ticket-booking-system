import { z } from 'zod';
import { paginationSchema } from './common.js';
import { movieCreateSchema, roomCreateSchema, roomUpdateSchema } from './catalog.js';

export const adminCatalogQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(150).default(''),
  status: z.enum(['all', 'active', 'inactive', 'coming_soon', 'now_showing', 'ended']).default('all'),
  format: z.enum(['all', '2D', '3D', 'IMAX']).default('all'),
  cinemaId: z.uuid().optional(),
});
export const adminMovieFormSchema = movieCreateSchema.pick({ title: true, durationMinutes: true, releaseDate: true, ageRating: true, status: true }).extend({ releaseDate: z.iso.date() });
export const adminRoomCreateSchema = roomCreateSchema.extend({ cinemaId: z.uuid() });
export const adminRoomUpdateSchema = roomUpdateSchema;
export const adminPricingFormSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên bảng giá.').max(120),
  format: z.enum(['2D', '3D', 'IMAX']),
  seatType: z.enum(['standard', 'vip', 'couple']),
  dayType: z.enum(['weekday', 'weekend', 'holiday']),
  priceVnd: z.coerce.number().int().min(1).max(10_000_000),
  isActive: z.boolean(),
});
export const adminComboFormSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên combo.').max(150),
  description: z.string().trim().max(500).nullable().optional(),
  priceVnd: z.coerce.number().int().min(0).max(10_000_000),
  imageUrl: z.union([z.url().max(500), z.literal('')]).nullable().optional(),
  isActive: z.boolean().default(true),
});
export const adminComboUpdateSchema = adminComboFormSchema
  .extend({ isActive: z.boolean().optional() })
  .partial();
export const adminMovieGenresSchema = z.object({
  genreIds: z.array(z.uuid()).max(20),
});
export const adminGenreCreateSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên thể loại.').max(100, 'Tên thể loại tối đa 100 ký tự.'),
});
export const adminGenreSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
});

export const adminMovieRowSchema = adminMovieFormSchema.extend({ id: z.uuid() });
export const adminRoomRowSchema = adminRoomCreateSchema.extend({ id: z.uuid(), cinemaName: z.string() });
export const adminPricingRowSchema = adminPricingFormSchema.extend({ id: z.uuid() });
export const adminComboRowSchema = adminComboFormSchema.extend({ id: z.uuid() });
export const adminCatalogMetaSchema = z.object({ page: z.int().positive(), pageSize: z.int().positive(), total: z.int().nonnegative(), totalPages: z.int().nonnegative() });
