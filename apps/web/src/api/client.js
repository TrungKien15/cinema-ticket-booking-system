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

function serializeBody(body) {
  if (
    body === undefined ||
    body === null ||
    typeof body === 'string' ||
    body instanceof FormData ||
    body instanceof URLSearchParams ||
    body instanceof Blob
  ) {
    return body;
  }
  return JSON.stringify(body);
}

export async function apiRequest(endpoint, options = {}) {
  const { baseUrl = API_BASE_URL, headers = {}, accessToken = null, body, ...rest } = options;
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`;

  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: serializeBody(body) } : {}),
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

const MAX_PAGE_SIZE = 100;

/** Reads every page of a paginated list, for screens that show the whole list at once. */
export async function apiRequestAll(endpoint, params = {}) {
  const readPage = (page) =>
    apiRequest(`${endpoint}?${new URLSearchParams({ ...params, page, pageSize: MAX_PAGE_SIZE })}`);
  const first = await readPage(1);
  const others = Array.from({ length: Math.max(0, (first?.meta?.totalPages ?? 1) - 1) }, (_, index) => readPage(index + 2));
  return [first, ...(await Promise.all(others))].flatMap((payload) => payload?.data ?? []);
}

export function createApiClient(baseUrl) {
  return (endpoint, options = {}) => apiRequest(endpoint, { baseUrl, ...options });
}
