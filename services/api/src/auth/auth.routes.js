import { Router } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from '@cinema/shared';
import { authenticate } from '../middlewares/auth.js';
import {
  createRateLimiter,
  noStore,
  validateBody,
  verifyCookieOrigin,
} from '../middlewares/security.js';
import { sendSuccess } from '../utils/errors.js';
import {
  changeUserPassword,
  getUserProfile,
  loginUser,
  logoutSession,
  registerUser,
  requestPasswordReset,
  resetUserPassword,
  rotateRefreshToken,
  updateUserProfile,
  verifyUserEmail,
} from './auth.service.js';
import { REFRESH_COOKIE_NAME, getRefreshCookieOptions } from './tokens.js';

export function createAuthRouter({ enableRateLimit = true } = {}) {
  const router = Router();
  const authStrictLimiter = enableRateLimit
    ? createRateLimiter({ windowMs: 60_000, limit: 20 })
    : (_req, _res, next) => next();

  router.use(noStore);

  router.post(
    '/register',
    authStrictLimiter,
    validateBody(registerSchema),
    async (req, res, next) => {
      try {
        const result = await registerUser(req.body);
        return sendSuccess(res, 201, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/verify-email',
    authStrictLimiter,
    validateBody(verifyEmailSchema),
    async (req, res, next) => {
      try {
        const result = await verifyUserEmail(req.body.token);
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/login',
    authStrictLimiter,
    validateBody(loginSchema),
    async (req, res, next) => {
      try {
        const session = await loginUser(req.body);
        res.cookie(REFRESH_COOKIE_NAME, session.rawRefreshToken, getRefreshCookieOptions());
        return sendSuccess(res, 200, {
          accessToken: session.accessToken,
          expiresInSeconds: session.expiresInSeconds,
          user: session.user,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post('/refresh', verifyCookieOrigin, async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      const session = await rotateRefreshToken(rawToken);
      res.cookie(REFRESH_COOKIE_NAME, session.rawRefreshToken, getRefreshCookieOptions());
      return sendSuccess(res, 200, {
        accessToken: session.accessToken,
        expiresInSeconds: session.expiresInSeconds,
        user: session.user,
      });
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE_NAME, {
        ...getRefreshCookieOptions(),
        maxAge: undefined,
      });
      return next(err);
    }
  });

  router.post('/logout', verifyCookieOrigin, async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      const result = await logoutSession(rawToken);
      res.clearCookie(REFRESH_COOKIE_NAME, {
        ...getRefreshCookieOptions(),
        maxAge: undefined,
      });
      return sendSuccess(res, 200, result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const user = await getUserProfile(req.user.id);
      return sendSuccess(res, 200, { user });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/me', authenticate, validateBody(updateProfileSchema), async (req, res, next) => {
    try {
      const user = await updateUserProfile(req.user.id, req.body);
      return sendSuccess(res, 200, { user });
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/forgot-password',
    authStrictLimiter,
    validateBody(forgotPasswordSchema),
    async (req, res, next) => {
      try {
        const result = await requestPasswordReset(req.body);
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/reset-password',
    authStrictLimiter,
    validateBody(resetPasswordSchema),
    async (req, res, next) => {
      try {
        const result = await resetUserPassword(req.body);
        res.clearCookie(REFRESH_COOKIE_NAME, {
          ...getRefreshCookieOptions(),
          maxAge: undefined,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/change-password',
    authenticate,
    validateBody(changePasswordSchema),
    async (req, res, next) => {
      try {
        const result = await changeUserPassword(req.user.id, req.body);
        res.clearCookie(REFRESH_COOKIE_NAME, {
          ...getRefreshCookieOptions(),
          maxAge: undefined,
        });
        return sendSuccess(res, 200, result);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
