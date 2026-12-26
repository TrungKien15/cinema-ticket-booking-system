import { revenueReportSchema } from '@cinema/shared';
import { apiRequest } from '@/api/client';

export async function readRevenueReport(query, accessToken, signal) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
  const payload = await apiRequest(`/admin/reports/revenue?${params}`, {
    accessToken, cache: 'no-store', signal,
  });
  return revenueReportSchema.parse(payload?.success === true ? payload.data : null);
}

export function revenueReportErrorMessage(error) {
  if (error?.status === 403) return 'Tài khoản không có quyền xem báo cáo của rạp này.';
  if (error?.status === 404) return 'Không tìm thấy rạp này trong phạm vi quản lý.';
  if (error?.status === 422) return 'Khoảng thời gian không hợp lệ.';
  if (error?.name === 'ZodError') return 'Dữ liệu báo cáo trả về không đúng định dạng.';
  return 'Chưa thể tải báo cáo. Vui lòng kiểm tra kết nối và thử lại.';
}
