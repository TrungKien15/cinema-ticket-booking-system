import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'crypto';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { ticketRoutes } from './tickets/send-ticket.routes.js';
import { verificationRoutes } from './verification/verify-email.routes.js';
import { cancellationRoutes } from './cancellations/send-cancellation.routes.js';

export const app = express();

app.use(helmet());

const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error('Blocked by CORS'));
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

app.use(
  pinoHttp({
    logger,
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

app.use('/api/v1/notifications', ticketRoutes, verificationRoutes, cancellationRoutes);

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
app.use((err, req, res, next) => {
  req.log ? req.log.error(err) : logger.error(err);
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: env.NODE_ENV === 'production' ? 'Đã xảy ra lỗi máy chủ nội bộ' : err.message,
    },
  });
});
