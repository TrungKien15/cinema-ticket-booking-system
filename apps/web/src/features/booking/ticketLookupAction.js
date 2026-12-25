import { bookingLookupSchema } from '@cinema/shared';
import { bookingLookupErrorMessage, lookupBookingTicket } from '@/api/bookingLookupApi';

/** Handles the POST of the lookup form. The code stays out of the URL, so it is not kept in history or logs. */
export async function ticketLookupAction({ request }) {
  const input = bookingLookupSchema.safeParse(Object.fromEntries(await request.formData()));
  if (!input.success) return { error: input.error.issues[0].message };

  try {
    return { ticket: await lookupBookingTicket(input.data) };
  } catch (error) {
    return { error: bookingLookupErrorMessage(error) };
  }
}
