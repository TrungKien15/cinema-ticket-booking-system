import { env } from './src/config/env.js';

export default {
  development: {
    client: 'pg',
    connection: env.DATABASE_URL,
    pool: { min: 2, max: 10 },
    migrations: {
      directory: './src/db/migrations',
    },
    seeds: {
      directory: './src/db/seeds',
    },
  },
  test: {
    client: 'pg',
    connection: process.env.DATABASE_TEST_URL || env.DATABASE_URL,
    pool: { min: 2, max: 10 },
    migrations: {
      directory: './src/db/migrations',
    },
    seeds: {
      directory: './src/db/seeds',
    },
  },
  production: {
    client: 'pg',
    connection: env.DATABASE_URL,
    pool: { min: 2, max: 20 },
    migrations: {
      directory: './src/db/migrations',
    },
  },
};
