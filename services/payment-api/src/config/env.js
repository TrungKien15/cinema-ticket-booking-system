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
  PORT: z.coerce.number().default(4002),
  DATABASE_URL: z.string().url().default('postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_payment'),
  DATABASE_SSL: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  INTERNAL_API_KEY: isTest
    ? z.string().min(16).default('test_internal_api_key_12345')
    : z.string().min(16),
  PAYMENT_SERVICE_TOKEN_PUBLIC_KEY: z.string().trim().default(''),
  WEBHOOK_HMAC_SECRET: isTest
    ? z.string().default('test_webhook_hmac_secret_key_12345')
    : z.string().min(16),
  CORE_API_URL: z.string().url().default('http://localhost:4001/api/v1'),
  CORS_ORIGIN: z.string().default('http://localhost:3000,http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables for Payment API:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

export const env = parsed.data;
