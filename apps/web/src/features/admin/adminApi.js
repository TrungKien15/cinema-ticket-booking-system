import { adminContextSchema, managedCinemaSchema } from '@cinema/shared';
import { apiRequest } from '@/api/client';

export async function readAdminContext(accessToken, signal) {
  const result = await apiRequest('/admin/context', {
    headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store', signal,
  });
  return adminContextSchema.parse(result?.success === true ? result.data : null);
}

export async function readAdminCinema(cinemaId, accessToken, signal) {
  const result = await apiRequest(`/admin/cinemas/${encodeURIComponent(cinemaId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store', signal,
  });
  return managedCinemaSchema.parse(result?.success === true ? result.data : null);
}
