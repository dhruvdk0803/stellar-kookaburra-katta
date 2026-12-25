import { Link } from 'react-router-dom';
import BrandLogo from '@/components/BrandLogo';
import { useBrands } from '@/hooks/useCatalog';
import { brandShopUrl } from '@/lib/catalog';
import SectionHeading from './SectionHeading';

const HomeBrands = () => {
  const { data: brands } = useBrands();
  if (!brands?.length) return null;
  const sorted = [...brands].sort((a, b) => (b.product_count ?? 0) - (a.product_count ?? 0));

  return (
    <section aria-labelledby="home-brands" className="wrap pb-12 sm:pb-16">
      <SectionHeading id="home-brands" title="Brands we stock" />
      <ul className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0 lg:grid-cols-7">
        {sorted.map((brand) => (
          <li key={brand.id} className="w-36 shrink-0 snap-start sm:w-auto">
            <Link
              to={brandShopUrl(brand.slug)}
              aria-label={`${brand.name}, ${brand.product_count ?? 0} products`}
              className="flex h-24 items-center justify-center rounded-md border border-gray-200 bg-white px-5 transition-colors duration-150 hover:border-gray-900"
            >
              <BrandLogo name={brand.name} logoUrl={brand.logo_url} className="max-h-12 w-full text-lg" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default HomeBrands;
