import { z } from 'zod';
import { adminCatalogMetaSchema, adminUserSchema } from '@cinema/shared';
import { apiRequest } from '@/api/client';

export const USER_ROLES = { customer: 'Khách hàng', staff: 'Nhân viên', manager: 'Quản lý rạp', admin: 'Quản trị viên' };
export const USER_STATUSES = { active: 'Đang hoạt động', locked: 'Đã khóa' };
/** Roles that work at one cinema, so they must be assigned to it. */
export const CINEMA_ROLES = ['staff', 'manager'];

const optional = (schema) => schema.optional().catch(undefined);

/** Filters of the users page, read from the URL. A value that makes no sense is ignored. */
export const usersFilterSchema = z.object({
  page: z.coerce.number().int().positive().catch(1),
  role: z.enum(['all', ...Object.keys(USER_ROLES)]).catch('all'),
  status: z.enum(['all', ...Object.keys(USER_STATUSES)]).catch('all'),
  q: optional(z.string().trim().min(1).max(150)),
  cinemaId: optional(z.uuid()),
});

export async function readAdminUsers(params, accessToken, signal) {
  const query = new URLSearchParams({ pageSize: '20' });
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) query.set(name, String(value));
  }
  const payload = await apiRequest(`/admin/users?${query}`, { accessToken, cache: 'no-store', signal });
  if (payload?.success !== true) throw new Error('Invalid users response');
  return { items: z.array(adminUserSchema).parse(payload.data), meta: adminCatalogMetaSchema.parse(payload.meta) };
}

/** Changes the role and cinema, or the status, of an account. */
export async function updateAdminUser(id, changes, accessToken) {
  const payload = await apiRequest(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', accessToken, body: changes });
  return adminUserSchema.parse(payload?.success === true ? payload.data : null);
}

export function updateUserErrorMessage(error) {
  return [404, 409, 422].includes(error?.status) ? error.message : 'Chưa thể cập nhật tài khoản. Vui lòng thử lại.';
}
