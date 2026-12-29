import { useEffect, type ReactNode } from 'react';
import { serverHead } from '@/lib/serverPage';
import { cn } from '@/lib/utils';
import WhatsAppButton from '@/components/WhatsAppButton';
import Footer from './Footer';
import Header from './Header';
import TabBar from './TabBar';

interface PageShellProps {
  /** Browser tab title; the shop name is added after it. */
  title?: string;
  children: ReactNode;
  className?: string;
  /** Replaces the phone tab bar, e.g. with a buy bar. */
  phoneBar?: ReactNode;
}

const SITE_TITLE = 'Katta Interiors | Interior and construction materials, Jaipur';

/** Header, footer and phone navigation shared by every storefront page. */
const PageShell = ({ title, children, className, phoneBar }: PageShellProps) => {
  const pageTitle = title ? `${title} | Katta Interiors` : SITE_TITLE;
  if (typeof document === 'undefined') serverHead.title = pageTitle;
  useEffect(() => { document.title = pageTitle; }, [pageTitle]);

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <a href="#main" className="sr-only z-50 bg-signal px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to content</a>
      <Header />
      <main id="main" tabIndex={-1} className={cn('flex-1 outline-none', className)}>{children}</main>
      <Footer />
      {phoneBar ?? <TabBar />}
      <WhatsAppButton />
    </div>
  );
};

export default PageShell;
