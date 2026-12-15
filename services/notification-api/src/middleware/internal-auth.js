import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

const hash = (value) => createHash('sha256').update(value).digest();
const expectedKey = hash(env.INTERNAL_API_KEY);

export function requireInternalApiKey(req, res, next) {
  const key = req.get('x-internal-api-key');
  if (!key || !timingSafeEqual(hash(key), expectedKey)) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Khóa API nội bộ không hợp lệ' },
    });
  }
  return next();
}
