/** Keeps a half-filled checkout form in this tab, so going back to the cart or a reload loses nothing. */
import { EMPTY_CHECKOUT_FORM, type CheckoutFormFields } from './checkout.ts';
import type { DeliveryLocation } from './location.ts';

const KEY = 'katta-checkout';
export interface CheckoutDraft { form: CheckoutFormFields; location: DeliveryLocation | null }

const store = (): Storage | null => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

export const loadCheckoutDraft = (): CheckoutDraft => {
  const draft: CheckoutDraft = { form: { ...EMPTY_CHECKOUT_FORM }, location: null };
  try {
    const saved = JSON.parse(store()?.getItem(KEY) ?? 'null');
    for (const field of Object.keys(draft.form) as (keyof CheckoutFormFields)[]) {
      if (typeof saved?.form?.[field] === 'string') draft.form[field] = saved.form[field];
    }
    const place = saved?.location;
    if (Number.isFinite(place?.latitude) && Number.isFinite(place?.longitude)) {
      draft.location = { latitude: place.latitude, longitude: place.longitude, label: typeof place.label === 'string' ? place.label : null };
    }
  } catch { /* unreadable: start with an empty form */ }
  return draft;
};
export const saveCheckoutDraft = (draft: CheckoutDraft): void => { try { store()?.setItem(KEY, JSON.stringify(draft)); } catch { /* not essential */ } };
export const clearCheckoutDraft = (): void => { try { store()?.removeItem(KEY); } catch { /* not essential */ } };
