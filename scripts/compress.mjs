// Runs after the build: puts tightly compressed copies beside every text file,
// so the server never has to compress one while somebody waits.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const brotli = promisify(brotliCompress), zip = promisify(gzip);
const root = path.resolve(import.meta.dirname, '../dist');
const files = (await readdir(root, { recursive: true })).filter((name) => /\.(js|css|svg|txt)$/.test(name));
await Promise.all(files.map(async (name) => {
  const file = path.join(root, name);
  const body = await readFile(file);
  if (body.length < 500) return;
  await Promise.all([
    writeFile(`${file}.br`, await brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } })),
    writeFile(`${file}.gz`, await zip(body, { level: 9 })),
  ]);
}));
console.log(`${files.length} files compressed`);
