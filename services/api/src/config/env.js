import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4001),
  DATABASE_URL: z.string().url().default('postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_core'),
  DATABASE_SSL: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  REFRESH_COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('strict'),
  JWT_ACCESS_SECRET: isTest
    ? z.string().min(32).default('test_jwt_access_secret_32_bytes_super_secure!')
    : z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 bytes'),
  JWT_REFRESH_SECRET: isTest
    ? z.string().min(32).default('test_jwt_refresh_secret_32_bytes_super_secure!')
    : z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 bytes'),
  JWT_ISSUER: z.string().min(1).default('cinema-api'),
  JWT_AUDIENCE: z.string().min(1).default('cinema-web'),
  INTERNAL_API_KEY: isTest
    ? z.string().default('test_internal_api_key_12345')
    : z.string().min(16),
  WEBHOOK_HMAC_SECRET: isTest
    ? z.string().default('test_webhook_hmac_secret_key_12345')
    : z.string().min(16),
  PAYMENT_SERVICE_TOKEN_PRIVATE_KEY: z.string().trim().default(''),
  PAYMENT_API_URL: z.string().url().default('http://localhost:4002/api/v1'),
  NOTIFICATION_API_URL: z.string().url().default('http://localhost:4003/api/v1'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGIN: z.string().default('http://localhost:3000,http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables for API:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

export const env = parsed.data;
