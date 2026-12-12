import { Router } from 'express';
import { db } from '../config/db.js';
import { sendSuccess } from '../utils/errors.js';

export function createCombosRouter() {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const rows = await db('concessions')
        .where({ is_active: true })
        .orderBy([
          { column: 'price_vnd', order: 'asc' },
          { column: 'name', order: 'asc' },
        ])
        .select('id', 'name', 'description', 'price_vnd', 'image_url', 'is_active');

      const items = rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description ?? '',
        unitPriceVnd: row.price_vnd,
        category: 'combo',
        badge: null,
        imageUrl: row.image_url ?? null,
        isAvailable: row.is_active,
      }));

      return sendSuccess(res, 200, items);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
