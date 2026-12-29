import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { CatalogCache } from './catalog.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { HttpError } from './errors.ts';
import type { Google, Razorpay, SendMail, SendOwnerAlert } from './services.ts';

export interface User { id: string; email: string; name: string | null; phone: string | null; role: 'customer' | 'admin' }

/** Everything a route may need. Built once at start-up; tests pass stand-ins. */
export interface Context {
  config: Config;
  db: Db;
  catalog: CatalogCache;
  razorpay: Razorpay | null;
  ownerAlert: SendOwnerAlert | null;
  /** null when the real shop has no mailbox yet. */
  mail: SendMail | null;
  google: Google | null;
}

export type Routes = (app: FastifyInstance, context: Context) => void | Promise<void>;

declare module 'fastify' {
  interface FastifyRequest { user: User | null }
}

export const requireUser = (request: FastifyRequest): User => {
  if (!request.user) throw new HttpError(401, 'Please sign in first.');
  return request.user;
};

export const requireAdmin = async (request: FastifyRequest, _reply?: FastifyReply) => {
  if (requireUser(request).role !== 'admin') throw new HttpError(403, 'This needs an administrator account.');
};

/** Checks request data and answers with the first problem in plain words. */
export const read = <S extends z.ZodType>(schema: S, value: unknown): z.output<S> => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  const field = issue.path.join('.');
  throw new HttpError(400, field ? `${field}: ${issue.message}` : issue.message);
};
