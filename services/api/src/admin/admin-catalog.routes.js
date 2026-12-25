import { Router } from 'express';
import {
  adminCatalogQuerySchema,
  adminComboFormSchema,
  adminComboUpdateSchema,
  adminGenreCreateSchema,
  adminGenreSchema,
  adminMovieFormSchema,
  adminMovieGenresSchema,
  adminPricingFormSchema,
  adminRoomCreateSchema,
  adminRoomUpdateSchema,
} from '@cinema/shared';
import { validateBody, validateQuery } from '../middlewares/security.js';
import { authorize } from '../middlewares/auth.js';
import { createGenre } from '../catalog/movies.service.js';
import { sendSuccess } from '../utils/errors.js';
import { assignMovieGenres, listAdminCatalog, saveAdminCatalog } from './admin-catalog.service.js';

export function createAdminCatalogRouter() {
  const router = Router();
  const resources = [
    { name: 'movies', create: adminMovieFormSchema, update: adminMovieFormSchema },
    { name: 'rooms', create: adminRoomCreateSchema, update: adminRoomUpdateSchema },
    { name: 'pricing', create: adminPricingFormSchema, update: adminPricingFormSchema },
    { name: 'combos', create: adminComboFormSchema, update: adminComboUpdateSchema },
  ];
  for (const resource of resources) {
    router.get(`/${resource.name}`, validateQuery(adminCatalogQuerySchema), async (req, res, next) => {
      try {
        const { items, meta } = await listAdminCatalog(resource.name, req.user, req.validatedQuery);
        return sendSuccess(res, 200, items, meta);
      } catch (error) { return next(error); }
    });
    const permission = resource.name === 'rooms' ? authorize('admin', 'manager') : authorize('admin');
    for (const method of ['post', 'patch']) {
      router[method](`/${resource.name}${method === 'patch' ? '/:id' : ''}`, permission,
        validateBody(method === 'post' ? resource.create : resource.update), async (req, res, next) => {
          try {
            const result = await saveAdminCatalog(resource.name, req.user, req.params.id, req.body);
            return sendSuccess(res, method === 'post' ? 201 : 200, result);
          } catch (error) { return next(error); }
        });
    }
  }

  router.put(
    '/movies/:id/genres',
    authorize('admin'),
    validateBody(adminMovieGenresSchema),
    async (req, res, next) => {
      try {
        const result = await assignMovieGenres(req.params.id, req.body.genreIds);
        return sendSuccess(res, 200, result);
      } catch (error) {
        return next(error);
      }
    }
  );

  router.post(
    '/genres',
    authorize('admin'),
    validateBody(adminGenreCreateSchema),
    async (req, res, next) => {
      try {
        const created = await createGenre(req.body);
        return sendSuccess(res, 201, adminGenreSchema.parse(created));
      } catch (error) {
        return next(error);
      }
    }
  );

  return router;
}
