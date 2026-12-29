import path from 'node:path';
import { z } from 'zod';

const text = z.string().trim().default('');

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is missing. Copy server/.env.example to server/.env.'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().default(4000),
  /** Address customers use. Links in emails and the Google sign-in return here. */
  PUBLIC_URL: z.url().default('http://localhost:8080'),
  /** Behind a proxy such as nginx, the visitor's address comes from its header. */
  TRUST_PROXY: z.stringbool().default(false),
  /** Uploaded images and, without a mailbox, unsent emails. Must be backed up. */
  DATA_DIR: z.string().default(path.resolve(import.meta.dirname, '../.data')),
  /** The GitHub commit this copy was built from. */
  KATTA_COMMIT: text,
  /** The built website. */
  WEB_DIR: z.string().default(path.resolve(import.meta.dirname, '../../dist')),
  RAZORPAY_KEY_ID: text,
  RAZORPAY_KEY_SECRET: text,
  RAZORPAY_WEBHOOK_SECRET: text,
  WHATSAPP_TOKEN: text,
  WHATSAPP_PHONE_NUMBER_ID: text,
  OWNER_WHATSAPP: text,
  WHATSAPP_TEMPLATE: z.string().default('new_order_alert'),
  WHATSAPP_TEMPLATE_LANG: z.string().default('en'),
  WHATSAPP_API_VERSION: z.string().default('v25.0'),
  GOOGLE_CLIENT_ID: text,
  GOOGLE_CLIENT_SECRET: text,
  /** e.g. smtps://name%40shop.in:password@smtp.example.com */
  SMTP_URL: text,
  MAIL_FROM: z.string().default('Katta Interiors <no-reply@localhost>'),
});

export type Config = z.infer<typeof Env>;

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => {
  const result = Env.safeParse(env);
  if (!result.success) {
    // Names only: values in here can be passwords.
    throw new Error(`Check server/.env:\n${result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`).join('\n')}`);
  }
  return result.data;
};
