import { rateLimit } from 'express-rate-limit';
import { parseAllowedOrigins } from '@cinema/shared';
import { env } from '../config/env.js';
import { AppError, sendError } from '../utils/errors.js';

export const allowedOrigins = parseAllowedOrigins(env.CORS_ORIGIN);

/**
 * Create a rate limiter returning a standardized 429 JSON error.
 */
export function createRateLimiter({ windowMs = 60_000, limit = 100 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) =>
      sendError(res, 429, 'RATE_LIMITED', 'Bạn đã gửi quá nhiều yêu cầu, vui lòng thử lại sau'),
  });
}

/**
 * Validate request body with a Zod schema and return 422 on invalid input.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ', parsed.error.flatten().fieldErrors)
      );
    }
    req.body = parsed.data;
    return next();
  };
}

/**
 * Validate query parameters with a Zod schema and store on req.validatedQuery (Express 5 safe).
 */
export function validateQuery(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Tham số truy vấn không hợp lệ', parsed.error.flatten().fieldErrors)
      );
    }
    req.validatedQuery = parsed.data;
    return next();
  };
}

/**
 * Protect cookie-based auth endpoints (/auth/refresh, /auth/logout) against CSRF
 * by validating Origin / Referer against the configured CORS whitelist.
 */
export function verifyCookieOrigin(req, _res, next) {
  const origin = req.get('origin');
  if (origin) {
    if (!allowedOrigins.includes(origin)) {
      return next(new AppError(403, 'ORIGIN_DENIED', 'Nguồn yêu cầu không hợp lệ'));
    }
    return next();
  }

  const referer = req.get('referer');
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowedOrigins.includes(refOrigin)) {
        return next(new AppError(403, 'ORIGIN_DENIED', 'Nguồn yêu cầu không hợp lệ'));
      }
    } catch {
      return next(new AppError(403, 'ORIGIN_DENIED', 'Nguồn yêu cầu không hợp lệ'));
    }
  }

  return next();
}

/**
 * Disable HTTP caching for sensitive endpoints returning personal or session data.
 */
export function noStore(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store');
  next();
}
