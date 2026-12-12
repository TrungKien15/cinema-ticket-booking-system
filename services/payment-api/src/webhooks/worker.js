import { setTimeout } from 'node:timers/promises';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { deliverNextWebhook } from './outbox.js';

export function startWebhookWorker() {
  const stop = new AbortController();
  const run = async () => {
    while (!stop.signal.aborted) {
      try {
        const result = await deliverNextWebhook({ coreApiUrl: env.CORE_API_URL, secret: env.WEBHOOK_HMAC_SECRET });
        if (result?.delivery === 'failed') {
          logger.warn({ eventId: result.eventId, status: result.status }, 'Core rejected payment webhook');
        }
      } catch (error) {
        logger.warn({ code: error.code }, 'Payment webhook worker could not process the outbox');
      }
      await setTimeout(1000, undefined, { signal: stop.signal, ref: false }).catch((error) => {
        if (!stop.signal.aborted) throw error;
      });
    }
  };

  const running = run();
  return async () => {
    stop.abort();
    await running;
  };
}
