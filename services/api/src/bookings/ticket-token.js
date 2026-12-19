import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Sign a deterministic URL-safe HMAC verification token for an electronic ticket QR payload.
 */
export function signTicketVerificationToken(bookingId, bookingCode) {
  return createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(JSON.stringify(['cinema-ticket-v1', bookingId, bookingCode]))
    .digest('base64url');
}

/**
 * Constant-time check for an incoming ticket QR verification token.
 */
export function verifyTicketVerificationToken(bookingId, bookingCode, candidateToken) {
  if (!candidateToken || typeof candidateToken !== 'string') return false;
  const expected = signTicketVerificationToken(bookingId, bookingCode);
  const actualBuf = Buffer.from(candidateToken.trim(), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}
