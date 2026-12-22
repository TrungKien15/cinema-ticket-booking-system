import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import { env } from '../config/env.js';
import { loadServiceTokenPrivateKey, signServiceToken } from '../middlewares/internal-auth.js';
import { AppError } from '../utils/errors.js';

async function callPaymentApi({ path, body, scope, requestId }) {
  const configuredKey = process.env.PAYMENT_SERVICE_TOKEN_PRIVATE_KEY || env.PAYMENT_SERVICE_TOKEN_PRIVATE_KEY;
  let privateKey = null;
  try {
    privateKey = loadServiceTokenPrivateKey(configuredKey);
  } catch {
    throw new AppError(503, 'PAYMENT_SERVICE_UNCONFIGURED', 'Khóa xác thực dịch vụ thanh toán không hợp lệ');
  }

  if (!privateKey) {
    throw new AppError(503, 'PAYMENT_SERVICE_UNCONFIGURED', 'Chưa cấu hình khóa xác thực dịch vụ thanh toán');
  }

  const serviceToken = await signServiceToken({
    privateKey,
    audience: PAYMENT_SERVICE_TOKEN.AUDIENCE,
    scope,
    issuer: PAYMENT_SERVICE_TOKEN.ISSUER,
  });

  const baseUrl = env.PAYMENT_API_URL.replace(/\/+$/, '');
  const headers = {
    'Content-Type': 'application/json',
    'X-Internal-Api-Key': env.INTERNAL_API_KEY,
    Authorization: `Bearer ${serviceToken}`,
    ...(requestId && { 'X-Request-Id': String(requestId) }),
  };

  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new AppError(502, 'PAYMENT_SERVICE_UNAVAILABLE', 'Không thể kết nối tới cổng thanh toán');
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    const status = response.status >= 500 ? 502 : response.status;
    const code = payload?.error?.code || 'PAYMENT_SERVICE_ERROR';
    const message = payload?.error?.message || 'Cổng thanh toán không thể xử lý yêu cầu';
    throw new AppError(status, code, message);
  }

  return payload.data;
}

export function requestPaymentIntent({ bookingId, amountVnd, requestId }) {
  return callPaymentApi({
    path: '/payments/create-intent',
    body: { bookingId, amountVnd },
    scope: PAYMENT_SERVICE_TOKEN.CREATE_INTENT,
    requestId,
  });
}

export function submitPaymentAttempt({ transactionCode, attemptId, method, outcome, requestId }) {
  return callPaymentApi({
    path: `/payments/${encodeURIComponent(transactionCode)}/attempts`,
    body: { attemptId, method, outcome },
    scope: PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT,
    requestId,
  });
}

export function requestPaymentRefund({ transactionCode, refundRequestId, amountVnd, reason, requestId }) {
  return callPaymentApi({
    path: `/payments/${encodeURIComponent(transactionCode)}/refunds`,
    body: { refundRequestId, amountVnd, ...(reason && { reason }) },
    scope: PAYMENT_SERVICE_TOKEN.CREATE_REFUND,
    requestId,
  });
}
