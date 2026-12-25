import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';

// scrypt is built into Node and works on a background thread, so one customer
// signing in never holds up the others. The settings are saved inside each hash
// and can be raised later without breaking older ones.
const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number, options: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const run = (password: string, salt: Buffer, N: number, r: number, p: number) => derive(password, salt, 32, { N, r, p, maxmem: 256 * N * r });

export const hashPassword = async (password: string, N = 2 ** 15): Promise<string> => {
  const salt = randomBytes(16);
  return ['scrypt', N, 8, 3, salt.toString('base64url'), (await run(password, salt, N, 8, 3)).toString('base64url')].join('$');
};

const matches = async (password: string, hash: string): Promise<boolean> => {
  // Accounts moved from Supabase have bcrypt hashes ($2a$...).
  if (hash.startsWith('$2')) return bcrypt.compare(password, hash);
  const [kind, N, r, p, salt, key] = hash.split('$');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64url');
  const actual = await run(password, Buffer.from(salt, 'base64url'), Number(N), Number(r), Number(p));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

// Checked when there is no such account, so a stranger can't tell the difference
// by how long the answer takes.
const decoy = hashPassword(randomBytes(16).toString('hex'));

export const checkPassword = async (password: string, hash: string | null | undefined): Promise<{ ok: boolean; outdated: boolean }> => {
  const ok = (await matches(password, hash ?? (await decoy))) && Boolean(hash);
  return { ok, outdated: ok && !hash!.startsWith('scrypt$') };
};
