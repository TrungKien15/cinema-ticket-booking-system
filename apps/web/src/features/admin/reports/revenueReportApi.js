import { z } from 'zod';
import { apiRequest } from '@/api/client';

// Contract for GET /admin/reports/revenue. The endpoint is not in services/api
// yet; the pull request describes what the backend needs to provide.

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.int().nonnegative();
const count = z.int().nonnegative();
const rate = z.number().min(0).max(1);

export const revenueReportQuerySchema = z.object({
  from: dateKey,
  to: dateKey,
  cinemaId: z.uuid().optional(),
}).refine(({ from, to }) => from <= to, { message: 'Ngày bắt đầu phải trước ngày kết thúc.', path: ['to'] });

export const revenueReportSchema = z.object({
  from: dateKey,
  to: dateKey,
  cinemaId: z.uuid().nullable(),
  summary: z.object({
    revenueVnd: money,
    ticketRevenueVnd: money,
    comboRevenueVnd: money,
    ticketsSold: count,
    bookingsCount: count,
    occupancyRate: rate,
  }),
  byMovie: z.array(z.object({ movieId: z.uuid(), movieTitle: z.string().min(1), revenueVnd: money, ticketsSold: count })),
  byCinema: z.array(z.object({ cinemaId: z.uuid(), cinemaName: z.string().min(1), revenueVnd: money, ticketsSold: count })),
  occupancyByRoom: z.array(z.object({
    roomId: z.uuid(),
    roomName: z.string().min(1),
    cinemaName: z.string().min(1),
    showtimesCount: count,
    seatsSold: count,
    seatCapacity: count,
    occupancyRate: rate,
  })),
});

export async function readRevenueReport(query, accessToken, signal) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
  const payload = await apiRequest(`/admin/reports/revenue?${params}`, {
    accessToken, cache: 'no-store', signal,
  });
  return revenueReportSchema.parse(payload?.success === true ? payload.data : null);
}

export function revenueReportErrorMessage(error) {
  if (error?.status === 403) return 'Tài khoản không có quyền xem báo cáo của rạp này.';
  if (error?.status === 404) return 'Máy chủ chưa hỗ trợ báo cáo doanh thu.';
  if (error?.status === 422) return 'Khoảng thời gian không hợp lệ.';
  if (error?.name === 'ZodError') return 'Dữ liệu báo cáo trả về không đúng định dạng.';
  return 'Chưa thể tải báo cáo. Vui lòng kiểm tra kết nối và thử lại.';
}
