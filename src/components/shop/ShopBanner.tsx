import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface ShopBannerProps {
  title: string;
  /** Photograph of the department being browsed. */
  photo?: string;
  breadcrumb: ReactNode;
  count: string;
  links: { id: string; label: string; to: string }[];
}

/** Top of a shop page. */
const ShopBanner = ({ title, photo, breadcrumb, count, links }: ShopBannerProps) => (
  <div className="relative overflow-hidden bg-gray-900 text-white">
    {photo && (
      <>
        <img src={photo} alt="" className="absolute inset-y-0 right-0 h-full w-[46%] object-cover sm:w-[42%]" />
        <span aria-hidden="true" className="absolute inset-y-0 right-0 w-[46%] bg-gradient-to-r from-gray-900 to-transparent sm:w-[42%]" />
      </>
    )}
    <div className="wrap relative flex min-h-[9.5rem] flex-col justify-between gap-6 py-5 sm:min-h-[12rem] sm:py-7">
      <div className={photo ? 'max-w-[66%] sm:max-w-[55%]' : undefined}>
        {breadcrumb}
        <h1 className="display mt-3 text-[clamp(1.875rem,8vw,2.5rem)] [overflow-wrap:anywhere] lg:text-5xl">{title}</h1>
        <p className="mt-2 min-h-6 text-gray-300" aria-live="polite">{count}</p>
      </div>
      {links.length > 1 && (
        <ul aria-label={`Types of ${title}`} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:max-w-[62%] sm:flex-wrap sm:px-0">
          {links.map((link) => (
            <li key={link.id} className="shrink-0">
              <Link to={link.to} className="flex min-h-10 items-center rounded-md border border-gray-500 bg-gray-900/80 px-3.5 font-medium transition-colors duration-150 hover:border-white hover:bg-white hover:text-gray-900">{link.label}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  </div>
);

export default ShopBanner;
