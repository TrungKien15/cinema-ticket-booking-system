import { Router } from 'express';
import {
  ROLES,
  movieCreateSchema,
  movieQuerySchema,
  movieSearchQuerySchema,
  movieUpdateSchema,
} from '@cinema/shared';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody, validateQuery } from '../middlewares/security.js';
import { sendSuccess } from '../utils/errors.js';
import {
  createMovie,
  getMovieByIdOrSlug,
  listGenres,
  listMovies,
  searchMovies,
  updateMovie,
} from './movies.service.js';

export function createMoviesRouter() {
  const router = Router();

  router.get('/', validateQuery(movieQuerySchema), async (req, res, next) => {
    try {
      const { items, meta } = await listMovies(req.validatedQuery);
      return sendSuccess(res, 200, items, meta);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/search', validateQuery(movieSearchQuerySchema), async (req, res, next) => {
    try {
      const items = await searchMovies(req.validatedQuery);
      return sendSuccess(res, 200, items);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:movieIdOrSlug', async (req, res, next) => {
    try {
      const movie = await getMovieByIdOrSlug(req.params.movieIdOrSlug);
      return sendSuccess(res, 200, movie);
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/',
    authenticate,
    authorize(ROLES.ADMIN),
    validateBody(movieCreateSchema),
    async (req, res, next) => {
      try {
        const created = await createMovie(req.body);
        return sendSuccess(res, 201, created);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/:movieId',
    authenticate,
    authorize(ROLES.ADMIN),
    validateBody(movieUpdateSchema),
    async (req, res, next) => {
      try {
        const updated = await updateMovie(req.params.movieId, req.body);
        return sendSuccess(res, 200, updated);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}

export function createGenresRouter() {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const genres = await listGenres();
      return sendSuccess(res, 200, genres);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
