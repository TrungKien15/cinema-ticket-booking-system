import { Router } from 'express';
import { adminContextSchema, managedCinemaSchema, revenueReportQuerySchema } from '@cinema/shared';
import { z } from 'zod';
import { getUserProfile } from '../auth/auth.service.js';
import { authenticate, authorize, scopeToCinema } from '../middlewares/auth.js';
import { noStore, validateQuery } from '../middlewares/security.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import { getManagedCinema, listManagedCinemas } from './admin.service.js';
import { generateRevenueReport } from './admin-reports.service.js';
import { createAdminCatalogRouter } from './admin-catalog.routes.js';
import { createAdminShowtimesRouter } from './admin-showtimes.routes.js';

export function createAdminRouter() {
  const router = Router();
  router.use(noStore, authenticate);
  router.use(async (req, _res, next) => {
    try {
      req.user = await getUserProfile(req.user.id);
      if (req.user.status !== 'active') throw new AppError(403, 'FORBIDDEN', 'Tài khoản đã bị khóa.');
      if (req.user.role === 'manager' && !req.user.cinemaId) {
        throw new AppError(403, 'FORBIDDEN', 'Tài khoản chưa được phân công rạp.');
      }
      return next();
    } catch (error) {
      return next(error);
    }
  });
  router.use(authorize('admin', 'manager'));
  router.use('/showtimes', createAdminShowtimesRouter());
  router.use(createAdminCatalogRouter());

  router.get('/context', async (req, res, next) => {
    try {
      const cinemas = await listManagedCinemas(req.user);
      return sendSuccess(res, 200, adminContextSchema.parse({ user: req.user, cinemas }));
    } catch (error) {
      return next(error);
    }
  });

  router.get('/cinemas/:cinemaId',
    scopeToCinema((req) => req.params.cinemaId, { notFoundOnMismatch: true }),
    async (req, res, next) => {
      try {
        if (!z.uuid().safeParse(req.params.cinemaId).success) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy rạp.');
        const cinema = await getManagedCinema(req.params.cinemaId);
        if (!cinema) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy rạp.');
        return sendSuccess(res, 200, managedCinemaSchema.parse(cinema));
      } catch (error) {
        return next(error);
      }
    });

  router.get('/reports/revenue', validateQuery(revenueReportQuerySchema), async (req, res, next) => {
    try {
      const report = await generateRevenueReport({
        user: req.user,
        ...req.validatedQuery,
      });
      return sendSuccess(res, 200, report);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
