import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import ProductImage from '@/components/product/ProductImage';
import { useCategories, useHomeCategories } from '@/hooks/useCatalog';
import { categoryShopUrl } from '@/lib/catalog';
import { departmentArt, departmentFor } from '@/lib/departments';
import SectionHeading from './SectionHeading';

const HomeCategories = () => {
  const { data: categories, isPending, isError } = useHomeCategories();
  const { data: all } = useCategories();
  const sorted = categories && [...categories].sort((a, b) => b.productCount - a.productCount);

  return (
    <section aria-labelledby="home-categories" className="wrap py-12 sm:py-16 lg:py-20">
      <SectionHeading id="home-categories" title="What does your home need?" />
      {!isPending && !sorted?.length ? (
        <p className="text-gray-700">
          {isError ? 'Categories could not be loaded right now.' : 'New categories are on their way.'} <Link to="/shop" className="link">Browse all products</Link>
        </p>
      ) : (
        <ul aria-busy={isPending} className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-9 lg:grid-cols-7">
          {isPending
            ? Array.from({ length: 14 }, (_, index) => <li key={index} aria-hidden="true" className="shimmer aspect-square" />)
            : sorted!.map((category) => {
              const department = departmentFor(category.slug, all);
              const art = departmentArt(department, category.image);
              return (
                <li key={category.id}>
                  <Link to={categoryShopUrl(category.slug)} className="group block">
                    <span className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-tile p-5 transition-colors duration-200 [@media(hover:hover)]:group-hover:bg-gray-200">
                      {art
                        ? <img src={art} alt="" loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />
                        : category.image && <ProductImage src={category.image} />}
                    </span>
                    <span className="mt-3 block font-semibold leading-snug underline-offset-4 group-hover:underline">{category.name}</span>
                    {department.note && <span className="mt-0.5 block text-pretty text-sm leading-snug text-gray-600">{department.note}</span>}
                  </Link>
                </li>
              );
            })}
          {!isPending && (
            <li>
              <Link to="/shop" className="group block">
                <span className="flex aspect-square items-center justify-center rounded-md bg-gray-900 text-white transition-colors duration-200 [@media(hover:hover)]:group-hover:bg-gray-700"><ArrowRight aria-hidden="true" className="h-8 w-8" strokeWidth={1.5} /></span>
                <span className="mt-3 block font-semibold leading-snug underline-offset-4 group-hover:underline">All products</span>
              </Link>
            </li>
          )}
        </ul>
      )}
    </section>
  );
};

export default HomeCategories;
