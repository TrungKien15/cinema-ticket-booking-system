import { z } from 'zod';
import { showtimeCreateSchema, showtimeQuerySchema, showtimeUpdateSchema } from './catalog.js';

export const schedulingQuerySchema = showtimeQuerySchema.extend({
  status: showtimeQuerySchema.shape.status.default('all'),
  date: z.iso.date().optional(),
});
export const schedulingCreateSchema = showtimeCreateSchema.extend({ status: z.literal('on_sale').default('on_sale') });
export const schedulingUpdateSchema = showtimeUpdateSchema;

export const showtimeLifecycle = {
  on_sale: ['started', 'cancelled'],
  started: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export const scheduledShowtimeSchema = z.object({
  id: z.uuid(), movieId: z.uuid(), movieTitle: z.string(), cinemaId: z.uuid(), cinemaName: z.string(),
  roomId: z.uuid(), roomName: z.string(), format: z.enum(['2D', '3D', 'IMAX']),
  startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), basePriceVnd: z.number().int().positive(),
  status: z.enum(['on_sale', 'started', 'completed', 'cancelled']),
});

// datetime-local in the scheduling form always represents Vietnam time.
export const schedulingFormSchema = z.object({
  cinemaId: z.uuid(), movieId: z.uuid(), roomId: z.uuid(),
  startsAtLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).refine((value) => z.iso.datetime({ offset: true }).safeParse(`${value}:00+07:00`).success),
  basePriceVnd: z.coerce.number().int().min(1000).max(10_000_000),
});
