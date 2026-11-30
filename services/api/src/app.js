import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'crypto';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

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

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'api',
    timestamp: new Date().toISOString(),
  });
});

// SSR endpoint for shareable movie pages (Open Graph meta tags for Facebook/Zalo/Telegram bots)
// As specified in Section 2.3: "SSR chỉ dùng cho trang chia sẻ"
app.get('/share/movies/:id', (req, res) => {
  const { id } = req.params;
  const clientUrl = `http://localhost:5173/movies/${encodeURIComponent(id)}`;

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Đặt Vé Xem Phim - Cinema Booking System</title>
  <meta property="og:title" content="Đặt vé xem phim trực tuyến | Cinema Booking" />
  <meta property="og:description" content="Xem lịch chiếu, chọn ghế VIP và đặt vé xem phim giá tốt tại chuỗi rạp toàn quốc." />
  <meta property="og:type" content="video.movie" />
  <meta property="og:url" content="${req.protocol}://${req.get('host')}/share/movies/${id}" />
  <meta http-equiv="refresh" content="0; url=${clientUrl}" />
</head>
<body>
  <p>Đang chuyển hướng tới trang chi tiết phim... <a href="${clientUrl}">Bấm vào đây nếu không tự chuyển hướng</a>.</p>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
});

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
