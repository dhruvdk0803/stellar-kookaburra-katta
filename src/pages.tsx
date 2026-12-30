import { lazy, Suspense, useState, type ComponentType } from 'react';
import { matchPath } from 'react-router-dom';

const Loading = () => <main className="flex min-h-screen items-center justify-center bg-white text-gray-600" role="status" aria-live="polite">Loading page…</main>;

/**
 * A page whose code is fetched when needed. Once fetched it draws at once, with no
 * waiting step around it: that also lets the browser take over a page drawn by the
 * server in one go, even when an answer arrives in the middle of it.
 */
const page = (load: () => Promise<{ default: ComponentType }>) => {
  let Ready: ComponentType | null = null;
  const preload = () => load().then((module) => { Ready = module.default; });
  const Later = lazy(load);
  const Page = () => {
    // Settled when the page opens: changing over later would restart it and lose what was typed.
    const [Now] = useState(() => Ready);
    return Now ? <Now /> : <Suspense fallback={<Loading />}><Later /></Suspense>;
  };
  return Object.assign(Page, { preload });
};

export interface PageRoute {
  path: string;
  /** The page's source file, so the server can tell browsers which code to fetch first. */
  file: string;
  Page: ReturnType<typeof page>;
  /** Drawn by the server too, so it appears before any code has run. */
  server?: boolean;
}

export const PAGES: PageRoute[] = [
  { path: '/', file: 'src/pages/Index.tsx', Page: page(() => import('./pages/Index')), server: true },
  { path: '/shop', file: 'src/pages/Shop.tsx', Page: page(() => import('./pages/Shop')), server: true },
  { path: '/product/:id', file: 'src/pages/ProductDetail.tsx', Page: page(() => import('./pages/ProductDetail')), server: true },
  { path: '/ideas', file: 'src/pages/Ideas.tsx', Page: page(() => import('./pages/Ideas')), server: true },
  { path: '/about', file: 'src/pages/About.tsx', Page: page(() => import('./pages/About')), server: true },
  { path: '/blog', file: 'src/pages/Blog.tsx', Page: page(() => import('./pages/Blog')), server: true },
  { path: '/blog/:id', file: 'src/pages/BlogPost.tsx', Page: page(() => import('./pages/BlogPost')), server: true },
  { path: '/contact', file: 'src/pages/Contact.tsx', Page: page(() => import('./pages/Contact')), server: true },
  { path: '/shipping', file: 'src/pages/Shipping.tsx', Page: page(() => import('./pages/Shipping')), server: true },
  { path: '/returns', file: 'src/pages/Returns.tsx', Page: page(() => import('./pages/Returns')), server: true },
  { path: '/privacy-policy', file: 'src/pages/PrivacyPolicy.tsx', Page: page(() => import('./pages/PrivacyPolicy')), server: true },
  { path: '/terms-of-service', file: 'src/pages/TermsOfService.tsx', Page: page(() => import('./pages/TermsOfService')), server: true },
  { path: '/delete-account', file: 'src/pages/DeleteAccount.tsx', Page: page(() => import('./pages/DeleteAccount')), server: true },
  { path: '/plumbing', file: 'src/pages/Plumbing.tsx', Page: page(() => import('./pages/Plumbing')) },
  { path: '/cart', file: 'src/pages/Cart.tsx', Page: page(() => import('./pages/Cart')) },
  { path: '/checkout', file: 'src/pages/Checkout.tsx', Page: page(() => import('./pages/Checkout')) },
  { path: '/payment-status', file: 'src/pages/PaymentStatus.tsx', Page: page(() => import('./pages/PaymentStatus')) },
  { path: '/wishlist', file: 'src/pages/Wishlist.tsx', Page: page(() => import('./pages/Wishlist')) },
  { path: '/login', file: 'src/pages/Login.tsx', Page: page(() => import('./pages/Login')) },
  { path: '/register', file: 'src/pages/Register.tsx', Page: page(() => import('./pages/Register')) },
  { path: '/forgot-password', file: 'src/pages/ForgotPassword.tsx', Page: page(() => import('./pages/ForgotPassword')) },
  { path: '/reset-password', file: 'src/pages/ResetPassword.tsx', Page: page(() => import('./pages/ResetPassword')) },
  { path: '/confirm-email', file: 'src/pages/ConfirmEmail.tsx', Page: page(() => import('./pages/ConfirmEmail')) },
  { path: '/account', file: 'src/pages/Account.tsx', Page: page(() => import('./pages/Account')) },
  { path: '/admin', file: 'src/pages/Admin.tsx', Page: page(() => import('./pages/Admin')) },
];
export const NotFoundPage = page(() => import('./pages/NotFound'));

export const findPage = (pathname: string): PageRoute | undefined => PAGES.find((route) => matchPath(route.path, pathname));

/** Fetches the code of a page someone is about to open. */
export const preloadPage = (pathname: string): void => { findPage(pathname)?.Page.preload().catch(() => { /* fetched again on the click */ }); };
