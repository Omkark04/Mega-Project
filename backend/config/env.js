const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { z } = require('zod');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  COOKIE_DOMAIN: z.string().optional().default(''),
  COOKIE_SAMESITE: z.enum(['lax', 'none', 'strict']).optional(),
  MONGODB_URI: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  REFRESH_TOKEN_EXPIRES_DAYS: z.coerce.number().default(7),
  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_BUCKET: z.string().optional().default(''),
  R2_BUCKET_NAME: z.string().optional().default(''),
  R2_PUBLIC_BASE_URL: z.string().optional().default(''),
  // Local dev only: auto-verify new accounts when no email provider is configured
  SKIP_EMAIL_VERIFICATION: z.string().optional().default('false'),
  RESEND_API_KEY: z.string().optional().default(''),
  MAIL_FROM: z.string().default('WorkSync <no-reply@example.com>'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  REDIS_URL: z.string().optional().default(''),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;
// Support either R2_BUCKET or R2_BUCKET_NAME
if (!data.R2_BUCKET && data.R2_BUCKET_NAME) {
  data.R2_BUCKET = data.R2_BUCKET_NAME;
}
// Ensure R2_PUBLIC_BASE_URL starts with https:// if provided without protocol
if (data.R2_PUBLIC_BASE_URL && !/^https?:\/\//i.test(data.R2_PUBLIC_BASE_URL)) {
  data.R2_PUBLIC_BASE_URL = `https://${data.R2_PUBLIC_BASE_URL}`;
}

module.exports = data;
