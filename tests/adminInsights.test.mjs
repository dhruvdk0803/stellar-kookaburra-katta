import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyTotals, findPriceWarnings } from '../src/lib/adminInsights.ts';

const now = Date.parse('2026-12-26T06:00:00Z');

test('orders fall on the India calendar day and only earned money counts', () => {
  const orders = [
    // 00:30 on the 26th in India, still the 25th in UTC.
    { created_at: '2026-12-25T19:00:00Z', status: 'confirmed', payment_provider: 'razorpay', payment_status: 'captured', total_amount: '500' },
    { created_at: '2026-12-26T05:00:00Z', status: 'pending', payment_provider: 'razorpay', payment_status: 'created', total_amount: 900 },
    { created_at: '2026-12-25T10:00:00Z', status: 'delivered', payment_method: 'upi_on_delivery', total_amount: 200 },
    { created_at: '2026-11-01T10:00:00Z', status: 'delivered', payment_method: 'upi_on_delivery', total_amount: 999 },
  ];
  const days = dailyTotals(orders, 3, now);
  assert.deepEqual(days.map((day) => [day.day, day.orders, day.revenue]), [
    ['2026-12-24', 0, 0], ['2026-12-25', 1, 200], ['2026-12-26', 2, 500],
  ]);
});

const group = (prices, extra = {}) => prices.map((price, index) => ({ id: String(index), name: `P${index}`, price, category_id: 'c', brand_id: 'b', ...extra }));

test('a missing digit stands out among similar prices', () => {
  const warnings = findPriceWarnings(group([1060, 1040, 1080, 1010, 1100, 1065, 1055, 1090, 103, 1070, 1045, 1033]));
  assert.deepEqual(warnings.map((warning) => warning.price), [103]);
});

test('ranges that vary widely, small groups and drafts are left alone', () => {
  assert.equal(findPriceWarnings(group([5, 7, 12, 49, 80, 150, 300, 900, 1200])).length, 0);
  assert.equal(findPriceWarnings(group([1000, 1000, 100])).length, 0);
  assert.equal(findPriceWarnings(group([1060, 1040, 1080, 1010, 1100, 1065, 1055, 1090, 103], { is_active: false })).length, 0);
});
