import { memo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { fetchProduct, type ProductSummary } from '@/api/catalog';
import { useCart } from '@/contexts/CartContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { cardPrice, isNewProduct } from '@/lib/homeCatalog';
import { formatRupees } from '@/lib/money';
import { getProductPrimaryImage } from '@/lib/productImages';
import { displayProductName } from '@/lib/productName';
import { cn } from '@/lib/utils';
import ProductImage from './ProductImage';
import QuantityStepper from './QuantityStepper';

const VARIANT_WORDS: Record<string, string> = { size: 'sizes', color: 'colours', colour: 'colours', finish: 'finishes' };

const ProductCard = ({ product, eager = false }: { product: ProductSummary; eager?: boolean }) => {
  const { cart, addToCart, updateQuantity } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const saved = isInWishlist(product.id);
  const name = displayProductName(product.name, product.brands?.name);
  const image = getProductPrimaryImage(product);
  const price = cardPrice(product);
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const soldOut = typeof product.stock === 'number' && product.stock <= 0;
  const inCart = cart.find((item) => item.id === product.id);
  const path = `/product/${product.id}`;
  // The product page can show these at once while the rest arrives.
  const known = { name, image, price: price?.amount ?? null };

  // Pointing at a product, or touching it, already fetches its details: the click then finds them ready.
  const client = useQueryClient();
  const timer = useRef(0);
  const fetchAhead = () => void client.prefetchQuery({ queryKey: ['product', product.id], queryFn: () => fetchProduct(product.id), staleTime: 30_000 });
  const ahead = {
    onPointerEnter: (event: React.PointerEvent) => { if (event.pointerType === 'mouse') timer.current = window.setTimeout(fetchAhead, 70); },
    onPointerLeave: () => window.clearTimeout(timer.current),
    onPointerDown: fetchAhead,
    onFocus: fetchAhead,
  };

  return (
    <article {...ahead} className="group relative flex h-full flex-col">
      <div className="relative">
        <Link to={path} state={{ known }} tabIndex={-1} aria-hidden="true" className="block aspect-square overflow-hidden rounded-md bg-tile p-4 sm:p-5">
          <ProductImage src={image} eager={eager} className="transition-transform duration-300 ease-out [@media(hover:hover)]:group-hover:scale-[1.04]" />
        </Link>
        {soldOut ? (
          <span className="absolute left-3 top-3 rounded bg-gray-900 px-2 py-1 text-sm font-semibold leading-none text-white">Out of stock</span>
        ) : isNewProduct(product.created_at) ? (
          <span className="absolute left-3 top-3 rounded bg-white px-2 py-1 text-sm font-semibold leading-none">New</span>
        ) : null}
        <button
          type="button"
          aria-pressed={saved}
          aria-label={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
          onClick={() => toggleWishlist(product.id)}
          className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full text-gray-600 transition-transform duration-150 ease-out hover:text-gray-900 active:scale-90"
        >
          <Heart className={cn('h-5 w-5', saved && 'fill-gray-900 text-gray-900')} />
        </button>
      </div>

      <div className="flex flex-1 flex-col pt-3">
        <p className="truncate text-sm text-gray-600">{product.brands?.name ?? '\u00a0'}</p>
        <h3 className="mt-0.5 line-clamp-2 text-[1.0625rem] font-medium leading-snug [overflow-wrap:anywhere]">
          <Link to={path} state={{ known }} className="underline-offset-4 hover:underline">{name}</Link>
        </h3>
        <div className="mt-auto pt-2">
          <p className="text-lg font-bold leading-tight">
            {price ? <>{price.from && <span className="text-base font-normal text-gray-600">From </span>}₹{formatRupees(price.amount)}</> : <span className="text-base font-medium">Ask for price</span>}
          </p>
          <div className="mt-3 h-11">
            {soldOut || !price ? (
              <Link to={path} state={{ known }} className="btn btn-line w-full px-2">View details</Link>
            ) : variants.length > 1 ? (
              <Link to={path} state={{ known }} aria-label={`Choose from ${variants.length} options of ${name}`} className="btn btn-line w-full px-2">
                {variants.length} {VARIANT_WORDS[String(variants[0]?.type).toLowerCase()] ?? 'options'}
              </Link>
            ) : inCart ? (
              <QuantityStepper size="sm" min={0} value={inCart.quantity} label={name} onChange={(quantity) => updateQuantity(product.id, quantity)} className="flex w-full border-gray-900" />
            ) : (
              <button
                type="button"
                aria-label={`Add ${name} to cart`}
                onClick={() => addToCart({ id: product.id, name: product.name, price: Number(product.price), image })}
                className="btn btn-line w-full px-2 [@media(hover:hover)]:hover:bg-gray-900 [@media(hover:hover)]:hover:text-white"
              >
                Add to cart
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export default memo(ProductCard);
