import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OutputInfo } from 'sharp';
import type { Queryable } from './db.ts';
import { HttpError } from './errors.ts';

export const MEDIA_FOLDERS = ['products', 'categories', 'brands'] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const FULL_SIZE = 2000;
const THUMB_SIZE = 520;
const FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heif', 'gif']);

/**
 * Checks an image by actually decoding it, then saves a web-sized copy and a
 * small one beside it (name.webp and name.thumb.webp). Re-encoding also drops
 * hidden data such as the location a phone photo was taken.
 */
export const saveImage = async (db: Queryable, dataDir: string, folder: MediaFolder, bytes: Buffer, sourceUrl: string | null = null): Promise<string> => {
  const refuse = () => new HttpError(400, 'Choose a JPG, PNG, WebP, AVIF or GIF image.');
  let full: { data: Buffer; info: OutputInfo };
  let thumb: Buffer;
  try {
    const image = sharp(bytes, { limitInputPixels: 60_000_000, failOn: 'error' }).rotate();
    const { format } = await image.metadata();
    if (!format || !FORMATS.has(format)) throw refuse();
    full = await image.clone().resize(FULL_SIZE, FULL_SIZE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
    thumb = await image.clone().resize(THUMB_SIZE, THUMB_SIZE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
  } catch {
    throw refuse();
  }
  const name = randomUUID();
  const target = path.join(dataDir, 'media', folder);
  await mkdir(target, { recursive: true });
  await Promise.all([writeFile(path.join(target, `${name}.webp`), full.data), writeFile(path.join(target, `${name}.thumb.webp`), thumb)]);
  const url = `/media/${folder}/${name}.webp`;
  await db.query('INSERT INTO media (path, source_url, width, height, bytes) VALUES ($1, $2, $3, $4, $5)', [url, sourceUrl, full.info.width, full.info.height, full.data.length]);
  return url;
};
