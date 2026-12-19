import { buildPgConnection } from '@cinema/shared';
import { env } from './src/config/env.js';

const config = {
  client: 'pg',
  connection: buildPgConnection(env.DATABASE_URL, env.DATABASE_SSL),
  pool: {
    min: 0,
    max: 10,
    afterCreate(connection, done) {
      connection.query('SET statement_timeout = 5000', (error) => done(error, connection));
    },
  },
  migrations: { directory: './src/db/migrations' },
  seeds: { directory: './src/db/seeds' },
};

export default {
  development: config,
  test: {
    ...config,
    connection: process.env.PAYMENT_DATABASE_TEST_URL || process.env.DATABASE_TEST_URL || env.DATABASE_URL,
  },
  production: {
    ...config,
    pool: { ...config.pool, max: 20 },
    seeds: undefined,
  },
};
