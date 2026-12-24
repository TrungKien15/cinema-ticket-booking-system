import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4003),
  DATABASE_URL: z.string().url().default('postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_notification'),
  DATABASE_SSL: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  INTERNAL_API_KEY: isTest
    ? z.string().default('test_internal_api_key_12345')
    : z.string().min(16),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  SMTP_USER: z.string().trim().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.email().default('notifications@cinema.test'),
  MAILTRAP_API_TOKEN: z.string().trim().default(''),
  MAILTRAP_SANDBOX_ID: z.string().trim().default(''),
  CLIENT_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
  CORS_ORIGIN: z.string().default('http://localhost:3000,http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables for Notification API:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

export const env = parsed.data;
