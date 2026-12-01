export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_CORE_API_URL ||
  'http://localhost:4001/api/v1';

export const PAYMENT_API_BASE_URL =
  import.meta.env.VITE_PAYMENT_API_URL || 'http://localhost:4002/api/v1';

export const USE_MOCK =
  import.meta.env.VITE_USE_MOCK === 'true' || import.meta.env.MODE === 'test';

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(endpoint, options = {}) {
  const { baseUrl = API_BASE_URL, headers = {}, ...rest } = options;
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`;

  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    ...rest,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message || 'Không thể kết nối tới máy chủ.',
      response.status,
      payload?.error?.code || 'REQUEST_FAILED',
      payload?.error?.details
    );
  }

  return payload;
}
