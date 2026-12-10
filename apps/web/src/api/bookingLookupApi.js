import { bookingTicketSchema } from '@cinema/shared';
import { ApiError, apiRequest } from './client';

export async function lookupBookingTicket(input) {
  const response = await apiRequest('/bookings/lookup', {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    body: JSON.stringify(input),
  });

  if (response?.success !== true) {
    throw new Error('Invalid booking lookup response');
  }
  return bookingTicketSchema.parse(response.data);
}

export function bookingLookupErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.code === 'BOOKING_NOT_FOUND') return 'Không tìm thấy vé theo mã đặt chỗ.';
    if (error.status === 429) return 'Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau.';
  }
  return 'Chưa thể tra cứu vé. Vui lòng thử lại.';
}
