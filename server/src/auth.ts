import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply } from 'fastify';
import type { Config } from './config.ts';
import type { User } from './context.ts';
import { one, type Queryable } from './db.ts';

export const SESSION_COOKIE = 'katta_session';
const SESSION_DAYS = 30;

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const cookieOptions = (config: Config) =>
  ({ path: '/', httpOnly: true, sameSite: 'lax', secure: config.PUBLIC_URL.startsWith('https:') }) as const;

export const startSession = async (db: Queryable, config: Config, reply: FastifyReply, userId: string) => {
  const token = newToken();
  await db.query('DELETE FROM sessions WHERE user_id = $1 AND expires_at < now()', [userId]);
  await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`, [hashToken(token), userId, SESSION_DAYS]);
  await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
  reply.setCookie(SESSION_COOKIE, token, { ...cookieOptions(config), maxAge: SESSION_DAYS * 86_400 });
};

export const endSession = async (db: Queryable, config: Config, reply: FastifyReply, token: string | undefined) => {
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  reply.clearCookie(SESSION_COOKIE, cookieOptions(config));
};

export const findSessionUser = async (db: Queryable, token: string): Promise<User | null> =>
  (await one<User>(db,
    `SELECT u.id, u.email, u.name, u.phone, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`, [hashToken(token)])) ?? null;

export const createEmailToken = async (db: Queryable, userId: string, kind: 'confirm' | 'reset', hours: number) => {
  const token = newToken();
  // Only the newest link works.
  await db.query('DELETE FROM email_tokens WHERE user_id = $1 AND kind = $2', [userId, kind]);
  await db.query('INSERT INTO email_tokens (token_hash, user_id, kind, expires_at) VALUES ($1, $2, $3, now() + make_interval(hours => $4))', [hashToken(token), userId, kind, hours]);
  return token;
};

/** Uses the link up. undefined when it is wrong, old or already used. */
export const useEmailToken = async (db: Queryable, token: string, kind: 'confirm' | 'reset'): Promise<string | undefined> =>
  (await one(db, 'DELETE FROM email_tokens WHERE token_hash = $1 AND kind = $2 AND expires_at > now() RETURNING user_id', [hashToken(token), kind]))?.user_id;
