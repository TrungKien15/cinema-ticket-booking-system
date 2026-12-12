import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { db } from './config/db.js';
import { startWebhookWorker } from './webhooks/worker.js';

const stopWebhookWorker = startWebhookWorker();
const server = app.listen(env.PORT, () => {
  logger.info(`🚀 Payment API running on port ${env.PORT} in ${env.NODE_ENV} mode`);
});

const shutdown = async () => {
  logger.info('Shutting down gracefully...');
  server.close(async () => {
    await stopWebhookWorker();
    await db.destroy();
    logger.info('Closed DB connections and HTTP server');
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
