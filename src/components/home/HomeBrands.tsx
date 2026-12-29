import { Link } from 'react-router-dom';
import BrandLogo from '@/components/BrandLogo';
import { useBrands } from '@/hooks/useCatalog';
import { brandShopUrl } from '@/lib/catalog';

/** The names people recognise, directly under the house. */
const HomeBrands = () => {
  const { data: brands } = useBrands();
  const sorted = [...(brands ?? [])].sort((a, b) => (b.product_count ?? 0) - (a.product_count ?? 0));

  return (
    <section aria-labelledby="home-brands" className="border-b border-gray-200 bg-white">
      <div className="wrap flex min-h-[5.5rem] items-center gap-6 lg:gap-10">
        <h2 id="home-brands" className="shrink-0 font-semibold leading-tight max-sm:sr-only">Brands you<br />already know</h2>
        <ul className="no-scrollbar -mx-4 flex min-w-0 flex-1 snap-x items-center gap-1 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,transparent,#000_1rem,#000_calc(100%-3rem),transparent)] sm:mx-0 sm:px-3">
          {sorted.map((brand) => (
            <li key={brand.id} className="shrink-0 snap-start">
              <Link
                to={brandShopUrl(brand.slug)}
                aria-label={`Shop ${brand.name}`}
                className="group flex h-16 w-[7.75rem] items-center justify-center px-4"
              >
                <BrandLogo name={brand.name} logoUrl={brand.logo_url} className="max-h-9 w-full text-lg opacity-70 grayscale transition duration-200 group-hover:opacity-100 group-hover:grayscale-0" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default HomeBrands;
