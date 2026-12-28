import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'crypto';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createAuthRouter } from './auth/auth.routes.js';
import { createBookingLookupRouter } from './bookings/booking-lookup.routes.js';
import { createBookingTransactionRouter } from './bookings/booking.routes.js';
import { createSeatHoldRouter } from './bookings/seat-hold.routes.js';
import { createCinemasRouter, createRoomsRouter } from './catalog/cinemas.routes.js';
import { createCombosRouter } from './catalog/combos.routes.js';
import { createGenresRouter, createMoviesRouter } from './catalog/movies.routes.js';
import { createShareRouter } from './catalog/share.routes.js';
import { createShowtimesRouter } from './catalog/showtimes.routes.js';
import { createWebhooksRouter } from './webhooks/payment-webhook.routes.js';
import { createAdminRouter } from './admin/admin.routes.js';
import { createStaffCheckInRouter } from './staff/staff-checkin.routes.js';
import { API_BASE_PATH, openApiDocument } from './openapi.js';
import { allowedOrigins, createRateLimiter } from './middlewares/security.js';
import { AppError, sendError } from './utils/errors.js';

const bodyParserErrorMap = new Map([
  ['entity.parse.failed', [400, 'INVALID_JSON', 'Nội dung JSON không hợp lệ']],
  ['entity.too.large', [413, 'PAYLOAD_TOO_LARGE', 'Kích thước yêu cầu vượt quá giới hạn 64 KiB']],
  ['encoding.unsupported', [415, 'UNSUPPORTED_ENCODING', 'Định dạng mã hóa không được hỗ trợ']],
]);

export function createApp({ enableRateLimit = true } = {}) {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(compression());

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new AppError(403, 'ORIGIN_DENIED', 'Origin không được phép bởi CORS'));
      },
      credentials: true,
    })
  );

  if (enableRateLimit) {
    app.use(createRateLimiter({ windowMs: 60_000, limit: 300 }));
  }

  app.use(cookieParser());
  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );

  app.use(
    pinoHttp({
      logger,
      autoLogging: env.NODE_ENV !== 'test',
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(incoming)
            ? incoming
            : randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-internal-api-key"]',
        'req.headers["x-webhook-signature"]',
        'req.headers["x-hold-token"]',
      ],
    })
  );

  // Health check endpoint
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
    });
  });

  // OpenAPI 3.1 JSON spec & Swagger UI
  app.get('/openapi.json', (_req, res) => {
    res.status(200).json(openApiDocument);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

  // SSR endpoint solely for shareable movie pages (Section 2.3)
  app.use('/share', createShareRouter());

  // API v1 Routes
  app.use(`${API_BASE_PATH}/auth`, createAuthRouter({ enableRateLimit }));
  app.use(`${API_BASE_PATH}/bookings`, createSeatHoldRouter({ enableRateLimit }));
  app.use(`${API_BASE_PATH}/bookings`, createBookingLookupRouter({ enableRateLimit }));
  app.use(`${API_BASE_PATH}/bookings`, createBookingTransactionRouter({ enableRateLimit }));
  app.use(`${API_BASE_PATH}/webhooks`, createWebhooksRouter());
  app.use(`${API_BASE_PATH}/cinemas`, createCinemasRouter());
  app.use(`${API_BASE_PATH}/combos`, createCombosRouter());
  app.use(`${API_BASE_PATH}/rooms`, createRoomsRouter());
  app.use(`${API_BASE_PATH}/genres`, createGenresRouter());
  app.use(`${API_BASE_PATH}/movies`, createMoviesRouter());
  app.use(`${API_BASE_PATH}/showtimes`, createShowtimesRouter());
  app.use(`${API_BASE_PATH}/admin`, createAdminRouter());
  app.use(`${API_BASE_PATH}/staff`, createStaffCheckInRouter({ enableRateLimit }));

  // 404 handler
  app.use((req, res) => {
    sendError(res, 404, 'NOT_FOUND', `Tài nguyên không tồn tại: ${req.method} ${req.url}`);
  });

  // Central error handler (never exposes stack traces or database errors)
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    const mappedBodyError = bodyParserErrorMap.get(err.type);
    if (mappedBodyError) {
      return sendError(res, ...mappedBodyError);
    }

    if (err instanceof AppError) {
      return sendError(res, err.status, err.code, err.message, err.details);
    }

    req.log ? req.log.error({ errCode: err.code }, 'Unhandled API error') : logger.error(err);
    return sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'Đã xảy ra lỗi máy chủ nội bộ');
  });

  return app;
}

export const app = createApp();
