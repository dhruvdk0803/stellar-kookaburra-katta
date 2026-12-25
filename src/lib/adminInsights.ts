/**
 * Pure calculations behind the admin overview. Only sibling modules with
 * explicit `.ts` specifiers are imported, so Node tests can load it directly.
 */
import { countsAsRevenue, type AdminOrderFields } from './adminOrders.ts';

interface DatedOrder extends AdminOrderFields { created_at: string; total_amount?: number | string | null }

// Days are India calendar days. UTC would push an order placed just after
// midnight in Jaipur into the day before.
const istDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export interface DayTotal { day: string; label: string; revenue: number; orders: number }

/** One entry per day, oldest first, ending today. `orders` counts every order placed that day. */
export const dailyTotals = (orders: DatedOrder[], days: number, now = Date.now()): DayTotal[] => {
  const totals = new Map<string, DayTotal>();
  for (let back = days - 1; back >= 0; back -= 1) {
    const date = new Date(now - back * 86_400_000);
    const day = istDay(date);
    totals.set(day, { day, label: date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }), revenue: 0, orders: 0 });
  }
  orders.forEach((order) => {
    const entry = totals.get(istDay(new Date(order.created_at)));
    if (!entry) return;
    entry.orders += 1;
    if (countsAsRevenue(order)) entry.revenue += Number(order.total_amount) || 0;
  });
  return [...totals.values()];
};

interface PricedProduct { id: string; name: string; price: number | string; category_id?: string | null; brand_id?: string | null; is_active?: boolean | null; variants?: { price?: number | string | null }[] | null }

export interface PriceWarning<P> { product: P; price: number; typical: number }

/**
 * Live products priced far from their neighbours, which usually means a missing
 * or extra digit. Only groups (same brand and category) whose prices normally
 * sit close together are checked, so a ₹5 pipe cap beside a ₹900 valve is fine
 * but a ₹103 sheet among ₹1,060 sheets is not.
 */
export const findPriceWarnings = <P extends PricedProduct>(products: P[]): PriceWarning<P>[] => {
  const groups = new Map<string, P[]>();
  products.forEach((product) => {
    if (product.is_active === false || !product.category_id || !(Number(product.price) > 0)) return;
    const key = `${product.brand_id}|${product.category_id}`;
    groups.set(key, [...(groups.get(key) ?? []), product]);
  });
  const warnings: PriceWarning<P>[] = [];
  groups.forEach((group) => {
    if (group.length < 8) return;
    const prices = group.map((product) => Number(product.price)).sort((a, b) => a - b);
    const at = (share: number) => prices[Math.floor((prices.length - 1) * share)];
    const typical = at(0.5);
    if (at(0.9) > at(0.1) * 2) return;
    group.forEach((product) => {
      const price = Number(product.price);
      if (price < typical * 0.4 || price > typical * 2.5) warnings.push({ product, price, typical });
    });
  });
  return warnings;
};
