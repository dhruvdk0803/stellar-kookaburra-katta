import type { ReactNode } from 'react';
import PageShell from '@/components/layout/PageShell';

/** Form on one side, a real door and lock on the other. */
const AuthLayout = ({ title, heading, intro, children }: { title: string; heading: string; intro?: ReactNode; children: ReactNode }) => (
  <PageShell title={title}>
    <div className="grid lg:min-h-[40rem] lg:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-12 sm:px-6 sm:py-16">
        <div className="w-full max-w-sm">
          <h1 className="title text-4xl">{heading}</h1>
          {intro && <p className="mt-3 text-lg leading-relaxed text-gray-700">{intro}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </div>
      <img src="/images/home/photo/lock-oak.webp" alt="" className="hidden h-full min-h-0 w-full object-cover lg:block" />
    </div>
  </PageShell>
);

export default AuthLayout;
