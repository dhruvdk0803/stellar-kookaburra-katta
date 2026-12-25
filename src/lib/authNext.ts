// Only these in-app pages may be opened after signing in; anything else in the
// address (including outside links) falls back to the account page.
const ALLOWED = ['/account', '/admin', '/checkout', '/cart', '/wishlist'];

export const nextPathFrom = (params: URLSearchParams): string => {
  const next = params.get('next');
  return next && ALLOWED.includes(next) ? next : '/account';
};
