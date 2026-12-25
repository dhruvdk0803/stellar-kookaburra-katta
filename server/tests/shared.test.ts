import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Until the switch, the live Supabase functions and this server must price
// orders with exactly the same code.
test('pricing, checkout and alert rules are identical to the live ones', async () => {
  const text = async (address: string) => (await readFile(new URL(address, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
  for (const name of ['pricing', 'checkout', 'orderAlert']) assert.equal(await text(`../src/orders/${name}.ts`), await text(`../../supabase/functions/_shared/${name}.ts`), name);
});
