import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import ProductImage from '@/components/product/ProductImage';
import { useHomeCategories } from '@/hooks/useCatalog';
import { categoryShopUrl } from '@/lib/catalog';
import SectionHeading from './SectionHeading';

const HomeCategories = () => {
  const { data: categories, isPending, isError } = useHomeCategories();
  const sorted = categories && [...categories].sort((a, b) => b.productCount - a.productCount);

  return (
    <section aria-labelledby="home-categories" className="wrap py-12 sm:py-16">
      <SectionHeading id="home-categories" title="Find it by category" to="/shop" linkLabel="All products" />
      {!isPending && !sorted?.length ? (
        <p className="text-gray-700">
          {isError ? 'Categories could not be loaded right now.' : 'New categories are on their way.'} <Link to="/shop" className="link">Browse all products</Link>
        </p>
      ) : (
        <ul aria-busy={isPending} className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-gray-200 bg-gray-200 sm:grid-cols-3 lg:grid-cols-6">
          {isPending
            ? Array.from({ length: 12 }, (_, index) => <li key={index} aria-hidden="true" className="aspect-[4/5] animate-pulse bg-gray-50" />)
            : sorted!.map((category, index) => (
              // The first two are the biggest ranges, so they get double tiles on wide screens.
              <li key={category.id} className={index < 2 ? 'lg:col-span-2' : undefined}>
                <Link to={categoryShopUrl(category.slug)} className="group flex h-full flex-col bg-white p-4 transition-colors duration-150 hover:bg-gray-50 sm:p-5">
                  <span className="text-[1.0625rem] font-semibold leading-snug sm:text-lg">{category.name}</span>
                  <span className="text-sm text-gray-600">{category.productCount} {category.productCount === 1 ? 'product' : 'products'}</span>
                  <span className="mt-3 block h-28 sm:mt-4 sm:h-36">
                    {category.image && <ProductImage src={category.image} className="transition-transform duration-300 ease-out group-hover:scale-[1.04]" />}
                  </span>
                </Link>
              </li>
            ))}
          {/* Takes whatever is left of the last row, so the grid never ends on a hole. */}
          {!isPending && (
            <li
              className="[grid-column:span_var(--rest-2)] sm:[grid-column:span_var(--rest-3)] lg:[grid-column:span_var(--rest-6)]"
              style={{
                '--rest-2': 2 - (sorted!.length % 2),
                '--rest-3': 3 - (sorted!.length % 3),
                '--rest-6': 6 - ((sorted!.length + 2) % 6),
              } as CSSProperties}
            >
              <Link to="/shop" className="flex h-full min-h-20 items-end bg-gray-900 p-4 text-lg font-semibold leading-snug text-white hover:bg-gray-800 sm:p-5">
                See everything in the shop
              </Link>
            </li>
          )}
        </ul>
      )}
    </section>
  );
};

export default HomeCategories;
