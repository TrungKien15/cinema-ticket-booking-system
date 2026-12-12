import { z } from 'zod';
import { authUserSchema } from './auth.js';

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
