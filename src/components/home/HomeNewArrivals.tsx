import type { ProductSummary } from '@/api/catalog';
import ProductGrid from '@/components/product/ProductGrid';
import { useNewArrivals } from '@/hooks/useCatalog';
import { isNewProduct } from '@/lib/homeCatalog';
import SectionHeading from './SectionHeading';

const HomeNewArrivals = () => {
  const { data: products, isPending } = useNewArrivals(10);
  if (!isPending && !products?.length) return null;
  // Only call them "new" while at least one really is.
  const title = products?.some((product) => isNewProduct(product.created_at)) ? 'Just arrived' : 'Latest additions';

  return (
    <section aria-labelledby="home-new" className="wrap py-12 sm:py-16 lg:py-20">
      <SectionHeading id="home-new" title={title} to="/shop" linkLabel="View all" />
      <ProductGrid products={products as ProductSummary[] | undefined} placeholders={10} className="lg:grid-cols-5" />
    </section>
  );
};

export default HomeNewArrivals;
