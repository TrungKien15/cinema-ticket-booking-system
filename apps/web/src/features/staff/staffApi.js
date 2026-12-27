import { z } from 'zod';
import { adminCatalogMetaSchema, authUserSchema, staffShowtimeAttendeesSchema } from '@cinema/shared';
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
 * Whether the current account may use the staff pages. The server still
 * decides every request; this only keeps other accounts off the pages.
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

const optional = (schema) => schema.optional().catch(undefined);

/** Filters of the staff showtimes page, read from the URL. A value that makes no sense is ignored. */
export const staffShowtimesFilterSchema = z.object({
  page: z.coerce.number().int().positive().catch(1),
  date: optional(z.iso.date()),
  cinemaId: optional(z.uuid()),
});

const staffShowtimeSchema = staffShowtimeAttendeesSchema.shape.showtime.extend({
  cinemaName: z.string(),
  totalSeats: z.int().nonnegative(),
  availableSeats: z.int().nonnegative(),
});

/** Reads the showtimes of a day, past ones included. The server limits staff and managers to their cinema. */
export async function readStaffShowtimes(params, accessToken, signal) {
  const query = new URLSearchParams({ pageSize: '20' });
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) query.set(name, String(value));
  }
  const result = await apiRequest(`/staff/showtimes?${query}`, { accessToken, cache: 'no-store', signal });
  if (result?.success !== true) throw new Error('Invalid showtimes response');
  return { items: z.array(staffShowtimeSchema).parse(result.data), meta: adminCatalogMetaSchema.parse(result.meta) };
}

export async function readAttendees(showtimeId, accessToken, signal) {
  const result = await apiRequest(`/staff/showtimes/${encodeURIComponent(showtimeId)}/attendees`, { accessToken, cache: 'no-store', signal });
  return staffShowtimeAttendeesSchema.parse(result?.success === true ? result.data : null);
}

const cinemasSchema = z.array(z.object({ id: z.uuid(), name: z.string() }));

export async function readCinemas(signal) {
  const result = await apiRequest('/cinemas?pageSize=100', { signal });
  return cinemasSchema.parse(result?.success === true ? result.data : null);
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
  CHECK_IN_TOO_EARLY: 'Chưa tới giờ soát vé. Chỉ soát được trong vòng 60 phút trước giờ chiếu.',
  VALIDATION_ERROR: 'Mã đặt chỗ không hợp lệ.',
  RATE_LIMITED: 'Thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
};

export function checkInErrorMessage(error) {
  if (error?.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error?.status === 403) return 'Tài khoản không có quyền soát vé.';
  if (error?.status === 429) return errorMessages.RATE_LIMITED;
  return errorMessages[error?.code] ?? 'Chưa thể soát vé. Vui lòng kiểm tra kết nối và thử lại.';
}
