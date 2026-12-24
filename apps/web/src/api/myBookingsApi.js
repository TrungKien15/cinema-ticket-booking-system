import { z } from 'zod';
import { myBookingItemSchema } from '@cinema/shared';
import { apiRequest } from './client';

export const MY_BOOKINGS_PAGE_SIZE = 10;

const myBookingsMetaSchema = z.object({
  page: z.int().positive(),
  pageSize: z.int().positive(),
  total: z.int().nonnegative(),
  totalPages: z.int().nonnegative(),
});

/** Reads one page of the signed-in customer's bookings, newest first. */
export async function readMyBookings({ page, status }, accessToken, signal) {
  const params = new URLSearchParams({ page, pageSize: MY_BOOKINGS_PAGE_SIZE, status });
  const response = await apiRequest(`/bookings/me?${params}`, { accessToken, cache: 'no-store', signal });
  if (response?.success !== true) throw new Error('Invalid booking history response');
  return {
    items: z.array(myBookingItemSchema).parse(response.data),
    meta: myBookingsMetaSchema.parse(response.meta),
  };
}
