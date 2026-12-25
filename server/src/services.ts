/** Outside services. Each sits behind a small interface so tests can use a stand-in. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import type { Config } from './config.ts';
import { HttpError } from './errors.ts';
import { toWhatsAppNumber } from './orders/orderAlert.ts';

const TIMEOUT_MS = 10_000;

// ---------------------------------------------------------------- Razorpay
export interface GatewayOrder { id: string; amount: number; status: string; receipt: string }
export interface GatewayPayment { id: string; amount: number; status: string; order_id: string }

export interface Razorpay {
  keyId: string;
  createOrder(input: { amount: number; receipt: string; notes: Record<string, string> }): Promise<GatewayOrder>;
  getOrder(id: string): Promise<GatewayOrder>;
  getPayment(id: string): Promise<GatewayPayment>;
  isPaymentSigned(orderId: string, paymentId: string, signature: string): boolean;
  isWebhookSigned(rawBody: Buffer, signature: string | undefined): boolean;
}

const isSigned = (payload: string | Buffer, secret: string, signature: string) => {
  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('hex'));
  const received = Buffer.from(signature.toLowerCase());
  return expected.length === received.length && timingSafeEqual(expected, received);
};

export const createRazorpay = (config: Config): Razorpay | null => {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: webhookSecret } = config;
  if (!keyId || !secret) return null;
  // A live key on a development machine would charge real cards.
  if (config.NODE_ENV !== 'production' && !keyId.startsWith('rzp_test_')) throw new Error('RAZORPAY_KEY_ID must be a test key (rzp_test_...) outside production.');

  const call = async <T>(route: string, body?: unknown): Promise<T> => {
    const response = await fetch(`https://api.razorpay.com/v1${route}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await response.json().catch(() => null)) as { error?: { description?: string } } | null;
    if (!response.ok || !data) throw new HttpError(502, data?.error?.description || 'Razorpay did not answer. Please try again.');
    return data as T;
  };
  return {
    keyId,
    createOrder: (input) => call('/orders', { ...input, currency: 'INR' }),
    getOrder: (id) => call(`/orders/${encodeURIComponent(id)}`),
    getPayment: (id) => call(`/payments/${encodeURIComponent(id)}`),
    isPaymentSigned: (orderId, paymentId, signature) => isSigned(`${orderId}|${paymentId}`, secret, signature),
    isWebhookSigned: (rawBody, signature) => Boolean(webhookSecret && signature) && isSigned(rawBody, webhookSecret, signature!),
  };
};

// ---------------------------------------------------------------- WhatsApp
/** Sends the owner's "new order" template. Throws when WhatsApp refuses it. */
export type SendOwnerAlert = (params: string[]) => Promise<void>;

export const createOwnerAlert = (config: Config): SendOwnerAlert | null => {
  const owner = toWhatsAppNumber(config.OWNER_WHATSAPP);
  if (!config.WHATSAPP_TOKEN || !config.WHATSAPP_PHONE_NUMBER_ID || !owner) return null;
  return async (params) => {
    const response = await fetch(`https://graph.facebook.com/${config.WHATSAPP_API_VERSION}/${config.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${config.WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: owner,
        type: 'template',
        template: {
          name: config.WHATSAPP_TEMPLATE,
          language: { code: config.WHATSAPP_TEMPLATE_LANG },
          components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      throw new Error(`WhatsApp answered ${response.status}: ${body?.error?.message ?? 'unknown error'}`);
    }
  };
};

// ------------------------------------------------------------------- email
export interface Mail { to: string; subject: string; text: string }
export type SendMail = (mail: Mail) => Promise<void>;

export const createMailer = (config: Config): SendMail => {
  if (config.SMTP_URL) {
    const transport = nodemailer.createTransport(config.SMTP_URL);
    return async (mail) => { await transport.sendMail({ from: config.MAIL_FROM, ...mail }); };
  }
  if (config.NODE_ENV === 'production') {
    return async () => { throw new Error('Email is not set up: SMTP_URL is empty.'); };
  }
  // No mailbox yet: keep each email as a file so links can still be opened.
  const outbox = path.join(config.DATA_DIR, 'outbox');
  return async (mail) => {
    await mkdir(outbox, { recursive: true });
    const file = path.join(outbox, `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`);
    await writeFile(file, `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
    console.log(`Email saved to ${file}`);
  };
};

// ------------------------------------------------------------------ Google
export interface GoogleProfile { sub: string; email: string; emailVerified: boolean; name: string | null }
export interface Google {
  authorizeUrl(input: { state: string; nonce: string; challenge: string }): string;
  exchange(input: { code: string; verifier: string; nonce: string }): Promise<GoogleProfile>;
}

export const createGoogle = (config: Config): Google | null => {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = config;
  if (!clientId || !clientSecret) return null;
  const redirectUri = new URL('/api/auth/google/callback', config.PUBLIC_URL).href;
  return {
    authorizeUrl: ({ state, nonce, challenge }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email profile',
        state, nonce, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
      })}`,
    async exchange({ code, verifier, nonce }) {
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = (await response.json().catch(() => null)) as { id_token?: string } | null;
      if (!response.ok || !data?.id_token) throw new Error(`Google answered ${response.status}`);
      // The token came straight from Google over HTTPS, so its claims can be
      // trusted once they are shown to be for this shop and this sign-in.
      const claims = JSON.parse(Buffer.from(data.id_token.split('.')[1] ?? '', 'base64url').toString()) as Record<string, unknown>;
      const fromGoogle = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
      if (!fromGoogle || claims.aud !== clientId || claims.nonce !== nonce || Number(claims.exp) * 1000 < Date.now()) throw new Error('Google sign-in could not be verified');
      return { sub: String(claims.sub), email: String(claims.email ?? '').toLowerCase(), emailVerified: claims.email_verified === true, name: typeof claims.name === 'string' ? claims.name : null };
    },
  };
};
