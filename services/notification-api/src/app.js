import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'crypto';
import { parseAllowedOrigins } from '@cinema/shared';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { ticketRoutes } from './tickets/send-ticket.routes.js';
import { verificationRoutes } from './verification/verify-email.routes.js';
import { cancellationRoutes } from './cancellations/send-cancellation.routes.js';
import { passwordResetRoutes } from './password-reset/reset-password.routes.js';
import { openApiDocument } from './openapi.js';

export const app = express();
app.set('trust proxy', env.TRUST_PROXY);

app.use(helmet());
app.use(compression());

const allowedOrigins = parseAllowedOrigins(env.CORS_ORIGIN);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(Object.assign(new Error('Origin denied'), { status: 403, code: 'ORIGIN_DENIED' }));
    },
    credentials: true,
  })
);

app.use(
  rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Bạn đã gửi quá nhiều yêu cầu, vui lòng thử lại sau' },
      }),
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '64kb', inflate: false }));

app.use(
  pinoHttp({
    logger,
    autoLogging: env.NODE_ENV !== 'test',
    genReqId: (req) => req.headers['x-request-id'] || randomUUID(),
  })
);

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'notification-api',
    timestamp: new Date().toISOString(),
  });
});

app.get('/openapi.json', (_req, res) => {
  res.status(200).json(openApiDocument);
});

app.use('/api/v1/notifications', ticketRoutes, verificationRoutes, cancellationRoutes, passwordResetRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Tài nguyên không tồn tại: ${req.method} ${req.url}`,
    },
  });
});

// Central error handler
app.use((err, req, res, _next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Kích thước yêu cầu vượt quá giới hạn 64 KiB' },
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'Nội dung JSON không hợp lệ' },
    });
  }
  req.log ? req.log.error(err) : logger.error(err);
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: env.NODE_ENV === 'production' && status >= 500 ? 'Đã xảy ra lỗi máy chủ nội bộ' : err.message,
    },
  });
});
