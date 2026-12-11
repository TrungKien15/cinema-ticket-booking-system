import { ROLES } from '@cinema/shared';
import { verifyAccessToken } from '../auth/tokens.js';
import { AppError } from '../utils/errors.js';

function extractBearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authorization header không hợp lệ');
  }
  return token;
}

/**
 * Require a valid Bearer JWT access token and populate req.user.
 */
export async function authenticate(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục'));
    }
    req.user = await verifyAccessToken(token);
    return next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    return next(new AppError(401, 'UNAUTHORIZED', 'Token không hợp lệ hoặc đã hết hạn'));
  }
}

/**
 * Populate req.user if a Bearer token is supplied; leave null for guest requests.
 */
export async function optionalAuthenticate(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    req.user = token ? await verifyAccessToken(token) : null;
    return next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    return next(new AppError(401, 'UNAUTHORIZED', 'Token không hợp lệ hoặc đã hết hạn'));
  }
}

/**
 * Enforce Role-Based Access Control (RBAC) on protected endpoints.
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này'));
    }
    return next();
  };
}

/**
 * Enforce cinema-level isolation for staff and manager roles.
 * Admins can access all cinemas. Returns 403 or 404 (to prevent IDOR discovery).
 */
export function scopeToCinema(resolveCinemaId, { notFoundOnMismatch = false } = {}) {
  return async (req, _res, next) => {
    try {
      if (!req.user) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục'));
      }
      if (req.user.role === ROLES.ADMIN) {
        return next();
      }

      const targetCinemaId = await resolveCinemaId(req);
      if (!targetCinemaId || req.user.cinemaId !== targetCinemaId) {
        if (notFoundOnMismatch) {
          return next(new AppError(404, 'NOT_FOUND', 'Tài nguyên không tồn tại'));
        }
        return next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập dữ liệu cụm rạp này'));
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Prevent IDOR on user-owned resources (bookings/tickets) by returning 404 for non-owners.
 */
export function ensureResourceOwner(resolveOwnerId) {
  return async (req, _res, next) => {
    try {
      if (!req.user) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục'));
      }
      if (req.user.role === ROLES.ADMIN) {
        return next();
      }
      const ownerId = await resolveOwnerId(req);
      if (!ownerId || ownerId !== req.user.id) {
        return next(new AppError(404, 'NOT_FOUND', 'Tài nguyên không tồn tại'));
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
