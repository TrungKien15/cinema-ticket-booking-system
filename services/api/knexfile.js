import { buildPgConnection } from '@cinema/shared';
import { env } from './src/config/env.js';

const configureSession = (conn, done) => {
  conn.query("SET statement_timeout = 5000; SET TIME ZONE 'Asia/Ho_Chi_Minh';", (err) => {
    done(err, conn);
  });
};

export default {
  development: {
    client: 'pg',
    connection: buildPgConnection(env.DATABASE_URL, env.DATABASE_SSL),
    pool: { min: 2, max: 10, afterCreate: configureSession },
    migrations: {
      directory: './src/db/migrations',
      tableName: 'knex_migrations',
    },
    seeds: {
      directory: './src/db/seeds',
    },
  },
  test: {
    client: 'pg',
    connection: process.env.DATABASE_TEST_URL || env.DATABASE_URL,
    pool: { min: 2, max: 10, afterCreate: configureSession },
    migrations: {
      directory: './src/db/migrations',
      tableName: 'knex_migrations',
    },
    seeds: {
      directory: './src/db/seeds',
    },
  },
  production: {
    client: 'pg',
    connection: buildPgConnection(env.DATABASE_URL, env.DATABASE_SSL),
    pool: { min: 2, max: 20, afterCreate: configureSession },
    migrations: {
      directory: './src/db/migrations',
      tableName: 'knex_migrations',
    },
  },
};
