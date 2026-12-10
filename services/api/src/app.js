import express from 'express';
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
import { API_BASE_PATH, openApiDocument } from './openapi.js';
import { allowedOrigins, createRateLimiter } from './middlewares/security.js';
import { AppError, sendError } from './utils/errors.js';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const bodyParserErrorMap = new Map([
  ['entity.parse.failed', [400, 'INVALID_JSON', 'Nội dung JSON không hợp lệ']],
  ['entity.too.large', [413, 'PAYLOAD_TOO_LARGE', 'Kích thước yêu cầu vượt quá giới hạn 64 KiB']],
  ['encoding.unsupported', [415, 'UNSUPPORTED_ENCODING', 'Định dạng mã hóa không được hỗ trợ']],
]);

export function createApp({ enableRateLimit = true } = {}) {
  const app = express();

  app.use(helmet());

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
  app.use(express.json({ limit: '64kb' }));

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
      redact: ['req.headers.authorization', 'req.headers.cookie'],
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

  // SSR endpoint for shareable movie pages (Open Graph meta tags for social crawlers)
  app.get('/share/movies/:id', (req, res) => {
    const safeId = encodeURIComponent(req.params.id);
    const clientUrl = `${env.CLIENT_URL}/movies/${safeId}`;
    const safeHref = escapeHtml(clientUrl);

    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Đặt Vé Xem Phim - Cinema Booking System</title>
  <meta property="og:title" content="Đặt vé xem phim trực tuyến | Cinema Booking" />
  <meta property="og:description" content="Xem lịch chiếu, chọn ghế VIP và đặt vé xem phim giá tốt tại chuỗi rạp toàn quốc." />
  <meta property="og:type" content="video.movie" />
  <meta property="og:url" content="${escapeHtml(`${req.protocol}://${req.get('host')}/share/movies/${safeId}`)}" />
  <meta http-equiv="refresh" content="0; url=${safeHref}" />
</head>
<body>
  <p>Đang chuyển hướng tới trang chi tiết phim... <a href="${safeHref}">Bấm vào đây nếu không tự chuyển hướng</a>.</p>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(html);
  });

  // API v1 Routes
  app.use(`${API_BASE_PATH}/auth`, createAuthRouter({ enableRateLimit }));
  app.use(`${API_BASE_PATH}/bookings`, createBookingLookupRouter({ enableRateLimit }));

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
