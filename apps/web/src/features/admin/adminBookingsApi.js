import { z } from 'zod';
import { adminCatalogMetaSchema, myBookingItemSchema } from '@cinema/shared';
import { apiRequest } from '@/api/client';
import { BOOKING_STATUSES } from '@/features/booking/bookingStatus';

const optional = (schema) => schema.optional().catch(undefined);

/** Filters of the bookings page, read from the URL. A value that makes no sense is ignored. */
export const adminBookingsQuerySchema = z.object({
  page: z.coerce.number().int().positive().catch(1),
  status: z.enum(['all', ...Object.keys(BOOKING_STATUSES)]).catch('all'),
  q: optional(z.string().trim().min(1).max(150)),
  cinemaId: optional(z.uuid()),
  showtimeId: optional(z.uuid()),
  from: optional(z.iso.date()),
  to: optional(z.iso.date()),
});

const adminBookingSchema = myBookingItemSchema.extend({
  customerName: z.string(),
  customerEmail: z.string(),
  customerPhone: z.string(),
});

/** Reads one page of bookings. Follows the contract proposed in issue #65. */
export async function readAdminBookings(params, accessToken, signal) {
  const query = new URLSearchParams({ pageSize: '20' });
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) query.set(name, String(value));
  }
  const payload = await apiRequest(`/admin/bookings?${query}`, { accessToken, cache: 'no-store', signal });
  if (payload?.success !== true) throw new Error('Invalid bookings response');
  return { items: z.array(adminBookingSchema).parse(payload.data), meta: adminCatalogMetaSchema.parse(payload.meta) };
}
