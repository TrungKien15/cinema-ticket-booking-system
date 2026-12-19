import { authUserSchema } from '@cinema/shared';
import { staffCheckInResultSchema } from './checkInSchemas';
import { apiRequest } from '@/api/client';

const CHECK_IN_ROLES = ['staff', 'manager', 'admin'];

export async function readCurrentUser(accessToken, signal) {
  const result = await apiRequest('/auth/me', { accessToken, cache: 'no-store', signal });
  return authUserSchema.parse(result?.success === true ? result.data?.user : null);
}

export async function readCinemaName(cinemaId, signal) {
  const result = await apiRequest(`/cinemas/${encodeURIComponent(cinemaId)}`, { signal });
  return result?.success === true && typeof result.data?.name === 'string' ? result.data.name : null;
}

/**
 * Whether the current account may use the check-in page. The server still
 * decides every check-in; this only keeps other accounts off the page.
 */
export function canCheckIn(user) {
  if (!user || user.status !== 'active' || !CHECK_IN_ROLES.includes(user.role)) return false;
  return user.role === 'admin' || Boolean(user.cinemaId);
}

export async function checkInTicket(input, accessToken) {
  const result = await apiRequest('/staff/check-in', {
    method: 'POST', accessToken, cache: 'no-store', body: input,
  });
  return staffCheckInResultSchema.parse(result?.success === true ? result.data : null);
}

const errorMessages = {
  BOOKING_NOT_FOUND: 'Không tìm thấy vé tại rạp này. Kiểm tra lại mã đặt chỗ.',
  INVALID_TICKET_QR: 'Mã QR không hợp lệ hoặc đã bị chỉnh sửa. Không cho khách vào.',
  ALREADY_CHECKED_IN: 'Vé này đã được soát trước đó.',
  BOOKING_NOT_PAID: 'Vé chưa được thanh toán.',
  BOOKING_CANCELLED: 'Vé đã bị hủy.',
  BOOKING_EXPIRED: 'Đơn đặt vé đã hết hạn giữ chỗ.',
  SHOWTIME_CANCELLED: 'Suất chiếu của vé đã bị hủy.',
  SHOWTIME_COMPLETED: 'Suất chiếu của vé đã kết thúc.',
  VALIDATION_ERROR: 'Mã đặt chỗ không hợp lệ.',
  RATE_LIMITED: 'Thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
};

export function checkInErrorMessage(error) {
  if (error?.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error?.status === 403) return 'Tài khoản không có quyền soát vé.';
  if (error?.status === 429) return errorMessages.RATE_LIMITED;
  return errorMessages[error?.code] ?? 'Chưa thể soát vé. Vui lòng kiểm tra kết nối và thử lại.';
}
