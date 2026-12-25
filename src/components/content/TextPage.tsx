import type { ReactNode } from 'react';
import PageShell from '@/components/layout/PageShell';

/** Long-form policy text at a comfortable reading width. */
const TextPage = ({ title, children }: { title: string; children: ReactNode }) => (
  <PageShell title={title}>
    <div className="wrap grid gap-x-14 gap-y-8 pb-20 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <h1 className="title text-4xl sm:text-5xl lg:sticky lg:top-44 lg:self-start">{title}</h1>
      <div className="max-w-2xl space-y-9 text-lg leading-relaxed text-gray-700 [&_a]:font-semibold [&_a]:text-gray-900 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-gray-900 [&_li]:mt-1.5 [&_p+p]:mt-4 [&_strong]:text-gray-900 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </div>
  </PageShell>
);

export default TextPage;
