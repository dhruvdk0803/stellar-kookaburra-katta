import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchProductsByIds } from '@/api/catalog';
import PageShell from '@/components/layout/PageShell';
import ProductGrid from '@/components/product/ProductGrid';
import { useWishlist } from '@/contexts/WishlistContext';

const Wishlist = () => {
  const { wishlist } = useWishlist();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['wishlist', [...wishlist].sort()],
    queryFn: () => fetchProductsByIds(wishlist),
    enabled: wishlist.length > 0,
    placeholderData: keepPreviousData,
  });
  // Filter locally too, so an item leaves the page the moment its heart is pressed.
  const products = data?.filter((product) => wishlist.includes(product.id));
  const empty = wishlist.length === 0 || (products !== undefined && products.length === 0);

  return (
    <PageShell title="Wishlist">
      <div className="wrap pb-16 pt-7 sm:pt-10">
        <h1 className="title text-[2rem] sm:text-[2.75rem]">Wishlist</h1>
        {empty ? (
          <>
            <p className="mt-3 max-w-md text-lg text-gray-700">Nothing saved yet. Press the heart on any product to keep it here while you decide.</p>
            <Link to="/shop" className="btn btn-signal mt-6">Shop materials</Link>
          </>
        ) : isError && !products ? (
          <>
            <p className="mt-3 text-lg text-gray-700">Your saved products didn’t load.</p>
            <button type="button" onClick={() => refetch()} className="btn btn-ink mt-6">Try again</button>
          </>
        ) : (
          <ProductGrid products={isPending ? undefined : products} placeholders={Math.min(10, wishlist.length)} className="mt-7 lg:grid-cols-5" />
        )}
      </div>
    </PageShell>
  );
};

export default Wishlist;
