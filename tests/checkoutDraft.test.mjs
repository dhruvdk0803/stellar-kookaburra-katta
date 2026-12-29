import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { EMPTY_CHECKOUT_FORM } from '../src/lib/checkout.ts';
import { clearCheckoutDraft, loadCheckoutDraft, saveCheckoutDraft } from '../src/lib/checkoutDraft.ts';

let data;
beforeEach(() => {
  data = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) } });
});

test('a half-filled form comes back, and is gone once the order is placed', () => {
  const draft = { form: { ...EMPTY_CHECKOUT_FORM, name: 'Asha', pin: '302001' }, location: { latitude: 26.9, longitude: 75.7, label: 'MI Road' } };
  saveCheckoutDraft(draft);
  assert.deepEqual(loadCheckoutDraft(), draft);
  clearCheckoutDraft();
  assert.deepEqual(loadCheckoutDraft(), { form: EMPTY_CHECKOUT_FORM, location: null });
});

test('damaged data never breaks checkout', () => {
  for (const text of ['{', '[]', '{"form":{"name":5},"location":{"latitude":"x"}}']) {
    data.set('katta-checkout', text);
    assert.deepEqual(loadCheckoutDraft(), { form: EMPTY_CHECKOUT_FORM, location: null });
  }
});
