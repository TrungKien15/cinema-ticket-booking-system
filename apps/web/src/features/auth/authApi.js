const apiBaseUrl = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_CORE_API_URL ||
  'http://localhost:4001/api/v1'
).replace(/\/+$/, '');

const unavailable = 'Chưa thể kết nối dịch vụ xác thực. Vui lòng thử lại sau.';

// Provisional contract for the core API handoff. Email links open /verify-email?token=….
async function authRequest(action, data, getErrorMessage = () => undefined, signal) {
  const response = await fetch(`${apiBaseUrl}/auth/${action}`, {
    method: 'POST',
    credentials: 'include',
    ...(data !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
    ...(signal && { signal }),
  }).catch(() => {
    throw new Error(unavailable);
  });

  const payload = await response.json().catch(() => null);
  if (response.status === 429) {
    throw new Error('Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.');
  }
  if (!response.ok || payload?.success !== true) {
    throw new Error(getErrorMessage(response.status, payload?.error?.code) ?? unavailable);
  }

  return payload.data;
}

function readAccessToken(session) {
  if (typeof session?.accessToken !== 'string' || !session.accessToken.trim()) {
    throw new Error(unavailable);
  }
  return session.accessToken;
}

export async function login(credentials) {
  const session = await authRequest('login', credentials, (status, code) => {
    if (code === 'EMAIL_NOT_VERIFIED') return 'Vui lòng xác thực email trước khi đăng nhập.';
    if (code === 'ACCOUNT_LOCKED') return 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.';
    if (status === 401) return 'Email hoặc mật khẩu không đúng.';
  });
  return readAccessToken(session);
}

export async function refreshAccessToken() {
  const session = await authRequest('refresh', undefined, undefined, AbortSignal.timeout(10_000));
  return readAccessToken(session);
}

/** Revokes the refresh-token cookie on the server. */
export async function logout() {
  await authRequest('logout', undefined, undefined, AbortSignal.timeout(10_000));
}

export function registerAccount(account) {
  return authRequest('register', account, (status) => {
    if (status === 409) return 'Email này đã có tài khoản. Bạn có thể đăng nhập.';
    if (status === 400 || status === 422) return 'Vui lòng kiểm tra lại thông tin đăng ký.';
  });
}

export function verifyEmail(token) {
  return authRequest('verify-email', { token }, (status) => {
    if ([400, 404, 410, 422].includes(status)) {
      return 'Liên kết xác thực đã hết hạn hoặc không hợp lệ.';
    }
  });
}

/** Asks for a reset link. The answer is the same whether or not the email has an account. */
export function requestPasswordReset(email) {
  return authRequest('forgot-password', { email });
}

export function resetPassword(token, newPassword) {
  return authRequest('reset-password', { token, newPassword }, (status, code) => {
    if (code === 'ACCOUNT_LOCKED') return 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.';
    if ([400, 404, 410].includes(status)) return 'Liên kết đặt lại mật khẩu đã hết hạn hoặc không hợp lệ.';
    if (status === 422) return 'Mật khẩu mới chưa hợp lệ. Vui lòng kiểm tra lại.';
  });
}
