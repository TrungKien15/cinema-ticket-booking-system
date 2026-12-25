import knex from 'knex';
import pg from 'pg';
import knexConfig from '../../knexfile.js';
import { env } from './env.js';

// Return PostgreSQL DATE (OID 1082) as 'YYYY-MM-DD' strings without local timezone shift.
pg.types.setTypeParser(1082, (value) => value);

export const db = knex(knexConfig[env.NODE_ENV] || knexConfig.development);
