import { z } from 'zod';
import { authUserSchema } from './auth.js';
import { paginationSchema } from './common.js';

export const managedCinemaSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  address: z.string(),
  city: z.string(),
  isActive: z.boolean(),
});

export const adminContextSchema = z.object({
  user: authUserSchema,
  cinemas: z.array(managedCinemaSchema),
});

export const adminUsersQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(150).optional(),
  role: z.enum(['all', 'customer', 'staff', 'manager', 'admin']).default('all'),
  status: z.enum(['all', 'active', 'locked']).default('all'),
  cinemaId: z.uuid().optional(),
});

export const adminUserSchema = authUserSchema.extend({
  cinemaName: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const adminUserUpdateSchema = z
  .object({
    role: z.enum(['customer', 'staff', 'manager', 'admin']).optional(),
    cinemaId: z.uuid().nullable().optional(),
    status: z.enum(['active', 'locked']).optional(),
  })
  .refine(
    (data) => data.role !== undefined || data.cinemaId !== undefined || data.status !== undefined,
    { message: 'Vui lòng cung cấp thông tin cần cập nhật.' }
  );
