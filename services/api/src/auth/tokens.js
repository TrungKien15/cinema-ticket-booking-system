import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const REFRESH_COOKIE_NAME = 'refresh_token';

const accessSecretKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

/**
 * Hash an opaque token with SHA-256 before persisting to PostgreSQL.
 */
export function hashToken(rawToken) {
  return createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Generate a cryptographically random opaque token.
 */
export function generateOpaqueToken(bytes = 48) {
  return randomBytes(bytes).toString('hex');
}

/**
 * Sign a short-lived (15m) HS256 JWT access token with iss, aud, sub, role, and cinemaId.
 */
export async function signAccessToken(user) {
  return new SignJWT({
    role: user.role,
    cinemaId: user.cinema_id ?? null,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(accessSecretKey);
}

/**
 * Verify JWT access token with explicit HS256 allowlist, issuer, audience, and expiry checks.
 */
export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, accessSecretKey, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });

  if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
    throw new Error('Invalid JWT claims');
  }

  return {
    id: payload.sub,
    role: payload.role,
    cinemaId: payload.cinemaId ?? null,
  };
}

/**
 * Cookie options for Refresh Token (HttpOnly, SameSite=Strict, Path restricted to /api/v1/auth).
 */
export function getRefreshCookieOptions() {
  const sameSite = env.REFRESH_COOKIE_SAME_SITE ?? 'strict';
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || sameSite === 'none',
    sameSite,
    path: '/api/v1/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
  };
}
