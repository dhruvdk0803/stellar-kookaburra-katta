import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ScrollManager from '@/components/ScrollManager';
import UpdateManager from '@/components/UpdateManager';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { WishlistProvider } from '@/contexts/WishlistContext';
import { finishHandover } from '@/lib/serverPage';
import { whenQuiet } from '@/lib/whenQuiet';
import { NotFoundPage, PAGES, preloadPage } from './pages';

const Messages = lazy(() => import('@/components/Messages'));

/** Stands beside the page, so its effect runs when the page itself has been taken over, not just the frame around it. */
const PageTaken = () => { useEffect(finishHandover, []); return null; };

/** Pop-up messages and the code of the likeliest next pages come once the first page is up. */
const AfterStart = () => {
  const [started, setStarted] = useState(false);
  useEffect(() => whenQuiet(() => { setStarted(true); preloadPage('/shop'); preloadPage('/product/x'); preloadPage('/cart'); }), []);
  return started ? <Suspense fallback={null}><Messages /></Suspense> : null;
};

// Kept for an hour, so Back shows the list at once even after a long look at a product.
export const createQueryClient = (gcTime = 60 * 60_000) => new QueryClient({ defaultOptions: { queries: { retry: 1, gcTime } } });

/** Everything inside the router. The browser and the server draw exactly the same thing. */
const App = ({ client, children }: { client: QueryClient; children?: ReactNode }) => (
  <QueryClientProvider client={client}>
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          {children}
          <ScrollManager />
          <UpdateManager />
          <Routes>
            {PAGES.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
            <Route path="/projects/*" element={<Navigate to="/ideas" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          <PageTaken />
          <AfterStart />
        </WishlistProvider>
      </CartProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
