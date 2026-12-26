import { authUserSchema } from '@cinema/shared';
import { ApiError, apiRequest } from './client';

export async function readProfile(accessToken, signal) {
  const response = await apiRequest('/auth/me', { accessToken, cache: 'no-store', signal });
  return authUserSchema.parse(response?.success === true ? response.data?.user : null);
}

/** Saves the name and phone number; `phoneNumber: null` removes the number. */
export async function updateProfile({ fullName, phoneNumber }, accessToken) {
  const response = await apiRequest('/auth/me', { method: 'PATCH', accessToken, body: { fullName, phoneNumber } });
  if (response?.success !== true) throw new Error('Invalid update profile response');
}

export function updateProfileErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (error.status === 422) return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.';
    if (error.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
  }
  return 'Chưa thể lưu hồ sơ. Vui lòng thử lại.';
}

/** Changes the password. The API then revokes every session of the account, this one included. */
export async function changePassword({ currentPassword, newPassword }, accessToken) {
  const response = await apiRequest('/auth/change-password', {
    method: 'POST',
    credentials: 'include',
    accessToken,
    body: { currentPassword, newPassword },
  });
  if (response?.success !== true) throw new Error('Invalid change password response');
}

export function changePasswordErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS') return 'Mật khẩu hiện tại không đúng.';
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (error.status === 422) return 'Mật khẩu mới chưa đáp ứng yêu cầu.';
    if (error.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
  }
  return 'Chưa thể đổi mật khẩu. Vui lòng thử lại.';
}
