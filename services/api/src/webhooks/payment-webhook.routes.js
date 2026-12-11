import { Router } from 'express';
import { paymentWebhookEventSchema } from '@cinema/shared';
import { verifyWebhookSignature } from '../middlewares/internal-auth.js';
import { noStore, validateBody } from '../middlewares/security.js';
import { sendSuccess } from '../utils/errors.js';
import { processPaymentWebhookEvent } from './payment-webhook.service.js';

export function createWebhooksRouter() {
  const router = Router();

  router.post(
    '/payment',
    noStore,
    verifyWebhookSignature,
    validateBody(paymentWebhookEventSchema),
    async (req, res, next) => {
      try {
        const data = await processPaymentWebhookEvent(req.body);
        return sendSuccess(res, 200, data);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
