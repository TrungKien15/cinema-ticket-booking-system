import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import {
  createPaymentAttemptSchema,
  createPaymentIntentSchema,
  createPaymentRefundSchema,
  parseAllowedOrigins,
  paymentAttemptParamsSchema,
  paymentRefundParamsSchema,
  PAYMENT_SERVICE_TOKEN,
} from '@cinema/shared';
import { loadServiceTokenPublicKey, readServiceTokenScopes } from './auth/service-token.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import {
  API_BASE_PATH,
  CREATE_INTENT_PATH,
  INTERNAL_API_KEY_HEADER,
  PAYMENT_ATTEMPTS_PATH,
  PAYMENT_REFUNDS_PATH,
  openApiDocument,
} from './openapi.js';
import { createPaymentAttempt } from './payments/attempt.js';
import { createPaymentIntent } from './payments/intent.js';
import { createPaymentRefund } from './payments/refund.js';

const allowedOrigins = parseAllowedOrigins(env.CORS_ORIGIN);
const hash = (value) => createHash('sha256').update(value).digest();
const apiKeyHash = hash(env.INTERNAL_API_KEY);

function sendError(res, status, code, message) {
  return res.status(status).json({ success: false, error: { code, message } });
}

function limitPerMinute(limit) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, 429, 'RATE_LIMITED', 'Bạn đã gửi quá nhiều yêu cầu'),
  });
}

function requireInternalKey(req, res, next) {
  if (!timingSafeEqual(hash(req.get(INTERNAL_API_KEY_HEADER) ?? ''), apiKeyHash)) {
    return sendError(res, 401, 'UNAUTHORIZED', 'Khóa API nội bộ không hợp lệ');
  }
  next();
}

function requireServiceToken(publicKey, requiredScope) {
  return async (req, res, next) => {
    if (!publicKey) {
      return sendError(res, 503, 'SERVICE_TOKEN_UNCONFIGURED', 'Khóa xác thực dịch vụ chưa được cấu hình');
    }

    const token = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') ?? '')?.[1];
    let scopes;
    try {
      if (!token) return sendError(res, 401, 'INVALID_SERVICE_TOKEN', 'Token dịch vụ không hợp lệ');
      scopes = await readServiceTokenScopes(token, publicKey);
    } catch {
      return sendError(res, 401, 'INVALID_SERVICE_TOKEN', 'Token dịch vụ không hợp lệ');
    }

    if (!scopes.includes(requiredScope)) {
      return sendError(res, 403, 'INSUFFICIENT_SERVICE_SCOPE', 'Token dịch vụ không đủ phạm vi truy cập');
    }
    next();
  };
}

function protectPaymentRoute(publicKey, requiredScope) {
  return [
    (_req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    },
    limitPerMinute(30),
    requireInternalKey,
    requireServiceToken(publicKey, requiredScope),
    express.json({ limit: '16kb', inflate: false }),
  ];
}

async function handleCreateIntent(req, res) {
  const parsed = createPaymentIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 422, 'VALIDATION_ERROR', 'bookingId hoặc amountVnd không hợp lệ');
  }

  const intent = await createPaymentIntent(parsed.data);
  if (!intent) {
    return sendError(res, 409, 'PAYMENT_INTENT_CONFLICT', 'Phiên thanh toán của đơn hàng không còn hợp lệ');
  }

  res.status(intent.created ? 201 : 200).json({ success: true, data: intent.data });
}

const attemptErrors = {
  PAYMENT_INTENT_NOT_FOUND: [404, 'Không tìm thấy phiên thanh toán'],
  PAYMENT_INTENT_EXPIRED: [409, 'Phiên thanh toán đã hết hạn'],
  PAYMENT_INTENT_CLOSED: [409, 'Phiên đã kết thúc và không nhận lần thử mới'],
  PAYMENT_ATTEMPT_CONFLICT: [409, 'Mã lần thử đã được sử dụng với thông tin khác'],
};

async function handleCreateAttempt(req, res) {
  const params = paymentAttemptParamsSchema.safeParse(req.params);
  const body = createPaymentAttemptSchema.safeParse(req.body);
  if (!params.success || !body.success) {
    return sendError(res, 422, 'VALIDATION_ERROR', 'Thông tin lần thử thanh toán không hợp lệ');
  }

  const result = await createPaymentAttempt(params.data.transactionCode, body.data);
  if (result.error) {
    const [status, message] = attemptErrors[result.error];
    return sendError(res, status, result.error, message);
  }

  res.status(result.created ? 201 : 200).json({ success: true, data: result.data });
}

const refundErrors = {
  PAYMENT_INTENT_NOT_FOUND: [404, 'Không tìm thấy phiên thanh toán'],
  PAYMENT_ALREADY_REFUNDED: [409, 'Giao dịch này đã được hoàn tiền trước đó'],
  PAYMENT_NOT_REFUNDABLE: [409, 'Chỉ có thể hoàn tiền cho giao dịch đã thanh toán thành công'],
  REFUND_AMOUNT_EXCEEDS_PAYMENT: [409, 'Số tiền hoàn vượt quá số tiền đã thanh toán'],
  REFUND_REQUEST_CONFLICT: [409, 'Mã yêu cầu hoàn tiền đã được sử dụng với thông tin khác'],
};

async function handleCreateRefund(req, res) {
  const params = paymentRefundParamsSchema.safeParse(req.params);
  const body = createPaymentRefundSchema.safeParse(req.body);
  if (!params.success || !body.success) {
    return sendError(res, 422, 'VALIDATION_ERROR', 'Thông tin yêu cầu hoàn tiền không hợp lệ');
  }

  const result = await createPaymentRefund(params.data.transactionCode, body.data);
  if (result.error) {
    const [status, message] = refundErrors[result.error];
    return sendError(res, status, result.error, message);
  }

  res.status(result.created ? 201 : 200).json({ success: true, data: result.data });
}

const requestErrors = new Map([
  ['entity.parse.failed', [400, 'INVALID_JSON', 'Nội dung JSON không hợp lệ']],
  ['request.size.invalid', [400, 'INVALID_REQUEST', 'Kích thước yêu cầu không hợp lệ']],
  ['origin.denied', [403, 'ORIGIN_DENIED', 'Nguồn yêu cầu không được phép']],
  ['entity.too.large', [413, 'PAYLOAD_TOO_LARGE', 'Nội dung yêu cầu vượt quá 16 KiB']],
  ['encoding.unsupported', [415, 'UNSUPPORTED_ENCODING', 'Định dạng mã hóa không được hỗ trợ']],
  ['charset.unsupported', [415, 'UNSUPPORTED_ENCODING', 'Bảng mã không được hỗ trợ']],
]);

export function createApp({ serviceTokenPublicKey = env.PAYMENT_SERVICE_TOKEN_PUBLIC_KEY } = {}) {
  const publicKey = loadServiceTokenPublicKey(serviceTokenPublicKey);
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(compression());
  app.use(pinoHttp({
    logger,
    autoLogging: env.NODE_ENV !== 'test',
    redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-internal-api-key"]'],
    genReqId(req, res) {
      const incoming = req.headers['x-request-id'];
      const id = typeof incoming === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(incoming)
        ? incoming
        : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    serializers: {
      req: ({ id, method, url }) => ({ id, method, path: url.split('?')[0] }),
      res: ({ statusCode }) => ({ statusCode }),
    },
  }));
  app.use(limitPerMinute(300));
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(Object.assign(new Error('Origin denied'), { type: 'origin.denied' }));
    },
    credentials: true,
  }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'payment-api', timestamp: new Date().toISOString() });
  });
  app.get('/openapi.json', (_req, res) => res.json(openApiDocument));
  app.post(
    [API_BASE_PATH + CREATE_INTENT_PATH, CREATE_INTENT_PATH],
    ...protectPaymentRoute(publicKey, PAYMENT_SERVICE_TOKEN.CREATE_INTENT),
    handleCreateIntent,
  );
  app.post(
    [API_BASE_PATH + PAYMENT_ATTEMPTS_PATH, PAYMENT_ATTEMPTS_PATH],
    ...protectPaymentRoute(publicKey, PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT),
    handleCreateAttempt,
  );
  app.post(
    [API_BASE_PATH + PAYMENT_REFUNDS_PATH, PAYMENT_REFUNDS_PATH],
    ...protectPaymentRoute(publicKey, PAYMENT_SERVICE_TOKEN.CREATE_REFUND),
    handleCreateRefund,
  );

  app.use((_req, res) => sendError(res, 404, 'NOT_FOUND', 'Tài nguyên không tồn tại'));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const response = requestErrors.get(err.type);
    if (response) return sendError(res, ...response);

    // Database and parser errors can contain raw request data. Log only the request ID and error codes.
    req.log.error({ errorCode: err.code, errorType: err.type }, 'Payment API request failed');
    return sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'Đã xảy ra lỗi máy chủ nội bộ');
  });

  return app;
}

export const app = createApp();
