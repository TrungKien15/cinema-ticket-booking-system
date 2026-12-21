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

export async function createCinema(values, accessToken) {
  const result = await apiRequest('/cinemas', {
    method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: values,
  }).catch((failure) => {
    // The API names the clash after the URL slug derived from the cinema name.
    if (failure.status === 409) failure.message = 'Đã có cụm rạp trùng tên. Vui lòng chọn tên khác.';
    throw failure;
  });
  return managedCinemaSchema.parse(result?.success === true ? result.data : null);
}

