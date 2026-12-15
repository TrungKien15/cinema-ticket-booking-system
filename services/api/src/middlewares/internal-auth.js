import { createHash, createHmac, createPrivateKey, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { PAYMENT_WEBHOOK_HEADERS } from '@cinema/shared';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const sha256 = (value) => createHash('sha256').update(String(value)).digest();
const expectedApiKeyHash = sha256(env.INTERNAL_API_KEY);

/**
 * Constant-time internal API key verification for server-to-server calls.
 */
export function requireInternalApiKey(req, _res, next) {
  const provided = req.get('x-internal-api-key') ?? '';
  if (!provided || !timingSafeEqual(sha256(provided), expectedApiKeyHash)) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Khóa API nội bộ không hợp lệ'));
  }
  return next();
}

/**
 * Compute HMAC-SHA256 signature over `${timestamp}.${rawBody}`.
 */
export function computeWebhookSignature(timestamp, rawBody, secret = env.WEBHOOK_HMAC_SECRET) {
  return createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
}

/**
 * Verify incoming payment webhook signature, 5-minute replay window, and event-id header.
 */
export function verifyWebhookSignature(req, _res, next) {
  const timestampRaw = req.get(PAYMENT_WEBHOOK_HEADERS.TIMESTAMP);
  const signature = req.get(PAYMENT_WEBHOOK_HEADERS.SIGNATURE);
  const headerEventId = req.get(PAYMENT_WEBHOOK_HEADERS.EVENT_ID);

  if (!timestampRaw || !signature || !headerEventId) {
    return next(new AppError(401, 'INVALID_WEBHOOK_HEADERS', 'Thiếu thông tin xác thực webhook'));
  }

  if (!/^\d+$/.test(timestampRaw)) {
    return next(new AppError(401, 'INVALID_WEBHOOK_TIMESTAMP', 'Thời điểm webhook không hợp lệ'));
  }

  const timestampSec = Number(timestampRaw);
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestampSec) > PAYMENT_WEBHOOK_HEADERS.MAX_CLOCK_SKEW_SECONDS) {
    return next(new AppError(401, 'EXPIRED_WEBHOOK_TIMESTAMP', 'Webhook đã quá giới hạn thời gian 5 phút'));
  }

  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return next(new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Chữ ký webhook không hợp lệ'));
  }

  const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
  const expectedSig = computeWebhookSignature(timestampRaw, rawBody, env.WEBHOOK_HMAC_SECRET);

  const actualBuf = Buffer.from(signature.toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    return next(new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Chữ ký webhook không khớp'));
  }

  if (req.body?.eventId && req.body.eventId !== headerEventId) {
    return next(new AppError(400, 'WEBHOOK_EVENT_MISMATCH', 'Header X-Webhook-Event-Id không khớp payload'));
  }

  return next();
}

/**
 * Load an Ed25519 private key from either PEM or base64-encoded PKCS#8 DER (matching Payment's SPKI DER format).
 */
export function loadServiceTokenPrivateKey(encodedKey) {
  if (!encodedKey) return null;
  const trimmed = String(encodedKey).trim();
  if (!trimmed) return null;

  const privateKey = trimmed.startsWith('-----BEGIN')
    ? createPrivateKey(trimmed)
    : createPrivateKey({ key: Buffer.from(trimmed, 'base64'), format: 'der', type: 'pkcs8' });

  if (privateKey.asymmetricKeyType !== 'ed25519') {
    throw new Error('PAYMENT_SERVICE_TOKEN_PRIVATE_KEY must be an Ed25519 private key');
  }
  return privateKey;
}

/**
 * Issue a short-lived (60s) Ed25519 service-to-service JWT with aud and scope (Section 3.1).
 */
export async function signServiceToken({ privateKey, audience, scope, issuer = 'cinema-api' }) {
  return new SignJWT({ scope })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime('60s')
    .sign(privateKey);
}

/**
 * Verify an Ed25519 service-to-service JWT enforcing audience, scope, and expiry.
 */
export async function verifyServiceToken(token, { publicKey, expectedAudience, requiredScope }) {
  const { payload } = await jwtVerify(token, publicKey, {
    algorithms: ['EdDSA'],
    audience: expectedAudience,
  });

  const scopes = String(payload.scope || '').split(/\s+/).filter(Boolean);
  if (requiredScope && !scopes.includes(requiredScope)) {
    throw new AppError(403, 'INSUFFICIENT_SERVICE_SCOPE', 'Token dịch vụ không đủ phạm vi truy cập');
  }
  return payload;
}
