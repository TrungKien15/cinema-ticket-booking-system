import { cancelBookingResponseSchema } from '@cinema/shared';
import { ApiError, apiRequest } from './client';

const MS_PER_HOUR = 60 * 60 * 1000;

/**
 * What the refund policy gives for cancelling a ticket now. The API applies the policy
 * itself; this mirrors services/api cancellation-policy.js so that customers see the
 * refund before they confirm. Returns null when the booking has nothing to cancel.
 */
export function previewCancellation(ticket, now = Date.now()) {
  if (ticket.status !== 'confirmed') return null;

  const hoursLeft = (Date.parse(ticket.startsAt) - now) / MS_PER_HOUR;
  if (ticket.showtimeCancelled || hoursLeft >= 24) {
    return { eligible: true, refundPercentage: 100, refundAmountVnd: ticket.totalAmountVnd };
  }
  if (hoursLeft >= 2) {
    return {
      eligible: true,
      refundPercentage: 50,
      refundAmountVnd: Math.max(1, Math.round(ticket.totalAmountVnd / 2)),
    };
  }
  return { eligible: false };
}

async function cancel(path, options) {
  const response = await apiRequest(path, { method: 'POST', cache: 'no-store', ...options });
  if (response?.success !== true) throw new Error('Invalid cancellation response');
  return cancelBookingResponseSchema.parse(response.data);
}

/** Cancels a booking of the signed-in customer. */
export function cancelMyBooking(bookingId, { reason }, accessToken) {
  return cancel(`/bookings/${encodeURIComponent(bookingId)}/cancel`, { accessToken, body: { reason } });
}

/** Cancels a booking without an account; the email must be the one the ticket was sent to. */
export function cancelBookingByCode({ bookingCode, customerEmail, reason }) {
  return cancel('/bookings/cancel-by-code', {
    credentials: 'omit',
    body: { bookingCode, customerEmail, reason },
  });
}

export function cancelBookingErrorMessage(error) {
  if (error instanceof ApiError) {
    // The API explains in Vietnamese why the policy refuses a cancellation.
    if (error.status === 409) return error.message;
    if (error.status === 404) return 'Không tìm thấy đơn đặt vé khớp với thông tin đã nhập.';
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (error.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
  }
  return 'Chưa thể hủy vé. Vui lòng tra cứu lại trạng thái vé trước khi thử lại.';
}
