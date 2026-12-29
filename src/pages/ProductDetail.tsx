import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Heart, Share2, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { fetchProduct, fetchRelatedProducts, type Product } from '@/api/catalog';
import PageShell from '@/components/layout/PageShell';
import ProductImage from '@/components/product/ProductImage';
import ProductGallery from '@/components/product/ProductGallery';
import ProductGrid from '@/components/product/ProductGrid';
import ProductReviews, { averageRating, Stars, useReviews } from '@/components/product/ProductReviews';
import QuantityStepper from '@/components/product/QuantityStepper';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { useHistoryState } from '@/hooks/useHistoryState';
import { useWishlist } from '@/contexts/WishlistContext';
import { brandShopUrl, categoryShopUrl } from '@/lib/catalog';
import { productCategoryLabel } from '@/lib/categories';
import { categoryDisplayName } from '@/lib/homeCatalog';
import { formatRupees } from '@/lib/money';
import { getProductPolicies } from '@/lib/policies';
import { getProductImages, getVariantDisplayImage } from '@/lib/productImages';
import { displayProductName } from '@/lib/productName';
import { shareProduct } from '@/lib/share';
import { SITE_ORIGIN, whatsappLink } from '@/lib/site';
import { buildFallbackSpecs, getCustomerFacingSpecs } from '@/lib/specs';
import { cn } from '@/lib/utils';

const VARIANT_LABELS: Record<string, string> = { size: 'Size', color: 'Colour', colour: 'Colour', finish: 'Finish' };
const LOW_STOCK = 10;

/** What the card that was clicked already showed. */
interface KnownProduct { name: string; image: string; price: number | null }

const LoadingProduct = ({ known }: { known?: KnownProduct }) => (
  <div className="wrap pb-10 pt-5 sm:pt-7" aria-busy="true" aria-label="Loading product">
    <div className="mb-4 h-5" />
    <div className="grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
      {known ? <div className="aspect-square rounded-md bg-tile p-6 sm:p-10"><ProductImage src={known.image} eager /></div> : <div className="shimmer aspect-square" />}
      <div className="space-y-4">
        {known ? (
          <>
            <div className="h-5" />
            <h1 className="title text-[1.75rem] [overflow-wrap:anywhere] sm:text-4xl">{known.name}</h1>
            {known.price !== null && <p className="pt-1 text-[2rem] font-bold leading-none sm:text-4xl">₹{formatRupees(known.price)}</p>}
          </>
        ) : <><div className="shimmer h-5 w-1/4" /><div className="shimmer h-12 w-4/5" /><div className="shimmer h-10 w-1/3" /></>}
        <div className="shimmer h-28" /><div className="shimmer h-12" />
      </div>
    </div>
  </div>
);

const ProductView = ({ product }: { product: Product }) => {
  const navigate = useNavigate();
  const { onlinePayment } = useAuth();
  const { addToCart, cart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const { data: reviews = [] } = useReviews(product.id);
  const { data: related } = useQuery({
    queryKey: ['related', product.id],
    queryFn: () => fetchRelatedProducts(product.id),
    enabled: Boolean(product.category_id),
    staleTime: 60_000,
  });

  const variants = Array.isArray(product.variants) ? product.variants : [];
  const images = getProductImages(product);
  const [variantIndex, setVariantIndex] = useHistoryState('option', Math.max(0, variants.findIndex((variant) => variant.is_default)));
  // The gallery opens on the catalogue photo; an option's own photo appears once that option is chosen.
  const [image, setImage] = useHistoryState('photo', images[0]);
  const [quantity, setQuantity] = useState(1);

  const variant = variants[variantIndex];
  const hasChoice = variants.length > 1;
  const price = Number(variant?.price ?? product.price);
  const stock = Number(product.stock ?? 0);
  const soldOut = stock <= 0;
  const name = displayProductName(product.name, product.brands?.name);
  const saved = isInWishlist(product.id);
  // Option photos kept outside the gallery still need a thumbnail once shown.
  const galleryImages = images.includes(image) ? images : [image, ...images];
  const cartId = hasChoice ? `${product.id}:v${variantIndex}` : product.id;
  const inCart = cart.find((item) => item.id === cartId)?.quantity ?? 0;

  const rawCategory = product.categories?.name ?? '';
  const categoryName = product.categories ? categoryDisplayName(product.categories.slug, productCategoryLabel(rawCategory) || rawCategory) : '';
  // GST wording stays in the saved text for order records but is not shown to customers.
  const description = (product.description ?? '').split(/\r?\n/).filter((line) => !/\bgst\b/i.test(line)).join('\n').trim();
  const savedSpecs = getCustomerFacingSpecs(product.specs);
  const specs = savedSpecs.length ? savedSpecs : buildFallbackSpecs({ brandName: product.brands?.name, categoryName, variants });
  const policies = getProductPolicies(product);
  const question = whatsappLink(`Hi Katta Interiors, I have a question about ${product.name}${hasChoice ? ` (${variant?.label})` : ''}: ${SITE_ORIGIN}/product/${product.id}`);

  const add = () => {
    addToCart(
      { id: cartId, name: product.name + (hasChoice ? ` (${variant.label})` : ''), price, image: image || images[0] },
      Math.min(quantity, stock),
    );
    toast.success(`${quantity > 1 ? `${quantity} × ` : ''}${name} added to cart`, { action: { label: 'View cart', onClick: () => navigate('/cart') } });
    setQuantity(1);
  };
  const share = async () => {
    if (await shareProduct(product.name, `${window.location.origin}/product/${product.id}`) === 'copied') toast.success('Link copied');
  };

  const phoneBar = (
    <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-gray-200 bg-white px-4 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 lg:hidden">
      <p className="min-w-0 flex-1 leading-tight">
        <span className="block text-xl font-bold">₹{formatRupees(price * quantity)}</span>
        {(hasChoice || quantity > 1) && <span className="block truncate text-sm text-gray-600">{[quantity > 1 && `${quantity} ×`, hasChoice ? variant?.label : `₹${formatRupees(price)}`].filter(Boolean).join(' ')}</span>}
      </p>
      <button type="button" onClick={add} disabled={soldOut} className="btn btn-signal h-12 min-w-[11rem] px-4">{soldOut ? 'Out of stock' : 'Add to cart'}</button>
    </div>
  );

  return (
    <PageShell title={name} phoneBar={phoneBar}>
      <div className="wrap pb-10 pt-5 sm:pt-7">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-gray-600">
          <ol className="flex flex-wrap items-center gap-x-2">
            <li><Link to="/" className="hover:text-gray-900 hover:underline">Home</Link></li>
            <li className="flex gap-2 before:content-['/']"><Link to="/shop" className="hover:text-gray-900 hover:underline">Shop</Link></li>
            {product.categories && <li className="flex gap-2 before:content-['/']"><Link to={categoryShopUrl(product.categories.slug)} className="hover:text-gray-900 hover:underline">{categoryName}</Link></li>}
          </ol>
        </nav>

        <div className="grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0"><ProductGallery images={galleryImages} selected={image} onSelect={setImage} name={name} /></div>

          <div className="min-w-0">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                {product.brands && <Link to={brandShopUrl(product.brands.slug)} className="text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline">{product.brands.name}</Link>}
                <h1 className="title mt-1 text-[1.75rem] [overflow-wrap:anywhere] sm:text-4xl">{name}</h1>
              </div>
              <div className="-mr-2 flex shrink-0">
                <button type="button" onClick={share} aria-label="Share this product" className="flex h-11 w-11 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100"><Share2 className="h-5 w-5" /></button>
                <button type="button" onClick={() => toggleWishlist(product.id)} aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} className="flex h-11 w-11 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 active:scale-95">
                  <Heart className={cn('h-5 w-5', saved && 'fill-gray-900 text-gray-900')} />
                </button>
              </div>
            </div>
            {reviews.length > 0 && <a href="#reviews" className="mt-3 inline-flex items-center gap-2 hover:underline"><Stars rating={averageRating(reviews)} />{reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</a>}

            <p className="mt-5 text-[2rem] font-bold leading-none sm:text-4xl">₹{formatRupees(price)}</p>
            <p className="mt-2 text-gray-600">Includes GST. Free shipping.</p>

            {hasChoice && (
              <fieldset className="mt-6">
                <legend className="mb-2.5">{VARIANT_LABELS[String(variants[0]?.type).toLowerCase()] ?? 'Option'}: <span className="font-semibold">{variant?.label}</span></legend>
                <div className="flex flex-wrap gap-2">
                  {variants.map((option, index) => (
                    <button
                      key={`${option.label}-${index}`}
                      type="button"
                      aria-pressed={index === variantIndex}
                      onClick={() => { setVariantIndex(index); setImage(getVariantDisplayImage(option, variants, images[0])); }}
                      className={cn(
                        'min-h-12 rounded-md border px-3.5 py-1.5 text-left leading-tight transition-colors duration-150',
                        index === variantIndex ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-300 hover:border-gray-900',
                      )}
                    >
                      <span className="block font-semibold">{option.label}</span>
                      <span className="block text-sm text-gray-600">₹{formatRupees(option.price)}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            <div className="mt-6 flex flex-wrap items-stretch gap-3">
              <QuantityStepper value={quantity} onChange={setQuantity} label={name} max={Math.min(100, Math.max(1, stock))} className="w-full border-gray-400 lg:w-[8.5rem]" />
              <button type="button" onClick={add} disabled={soldOut} className="btn btn-signal hidden min-h-12 flex-1 px-6 text-lg lg:inline-flex">
                <ShoppingCart aria-hidden="true" className="h-5 w-5" />{soldOut ? 'Out of stock' : quantity > 1 ? `Add ${quantity} for ₹${formatRupees(price * quantity)}` : 'Add to cart'}
              </button>
            </div>
            {inCart > 0 && <p className="mt-3 text-gray-700">{inCart} already in your cart. <Link to="/cart" className="link">View cart</Link></p>}
            {!soldOut && stock <= LOW_STOCK && <p className="mt-3 font-medium text-destructive">Only {stock} left</p>}
            <a href={question} target="_blank" rel="noopener noreferrer" className="btn btn-line mt-3 w-full"><WhatsAppIcon />Ask about this on WhatsApp</a>

            {specs.length > 0 && (
              <section aria-labelledby="specs-title" className="mt-9">
                <h2 id="specs-title" className="title text-xl">Specifications</h2>
                <dl className="mt-3 border-t border-gray-200">
                  {specs.map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-b border-gray-200 py-2.5">
                      <dt className="text-gray-600">{label}</dt>
                      <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <Accordion type="multiple" defaultValue={['description']} className="mt-6">
              {description && (
                <AccordionItem value="description" className="border-gray-200">
                  <AccordionTrigger className="py-4 text-xl font-semibold hover:no-underline">Description</AccordionTrigger>
                  <AccordionContent className="whitespace-pre-line pb-5 text-base leading-relaxed text-gray-700 [overflow-wrap:anywhere]">{description}</AccordionContent>
                </AccordionItem>
              )}
              <AccordionItem value="delivery" className="border-gray-200">
                <AccordionTrigger className="py-4 text-xl font-semibold hover:no-underline">Delivery and payment</AccordionTrigger>
                <AccordionContent className="space-y-3 pb-5 text-base leading-relaxed text-gray-700">
                  <p>Shipping is free. In Jaipur we try to deliver available items in under 2 hours; this is an aim, not a guarantee. We’ll confirm arrangements for other places and oversized items.</p>
                  <p>{onlinePayment ? 'Pay online, or choose UPI on Delivery.' : 'Pay by UPI when it arrives.'} <Link to="/shipping" className="link">Shipping policy</Link></p>
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="returns" className="border-gray-200">
                <AccordionTrigger className="py-4 text-xl font-semibold hover:no-underline">Returns and replacement</AccordionTrigger>
                <AccordionContent className="space-y-4 pb-5 text-base leading-relaxed text-gray-700">
                  <section><h3 className="font-semibold text-gray-900">Return policy</h3><p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{policies.returnPolicy}</p></section>
                  <section><h3 className="font-semibold text-gray-900">Replacement policy</h3><p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{policies.replacementPolicy}</p></section>
                  <p className="flex flex-wrap gap-x-5 gap-y-2">
                    <Link to="/returns" className="link">Full returns policy</Link>
                    <a href={whatsappLink(`Hi Katta Interiors, I need help with a return/replacement for: ${product.name}. My order number is: `)} target="_blank" rel="noopener noreferrer" className="link">Get help on WhatsApp</a>
                  </p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>
      </div>

      <div className="wrap"><ProductReviews productId={product.id} /></div>
      {related && related.length > 0 && (
        <section aria-labelledby="related-title" className="wrap border-t border-gray-200 py-10 sm:py-14">
          <h2 id="related-title" className="title mb-6 text-2xl sm:text-3xl">More in {categoryName || 'this range'}</h2>
          <ProductGrid products={related} className="lg:grid-cols-5" />
        </section>
      )}
    </PageShell>
  );
};

const ProductDetail = () => {
  const { id = '' } = useParams<{ id: string }>();
  const { known } = (useLocation().state ?? {}) as { known?: KnownProduct };
  const { data: product, isPending, isError, refetch } = useQuery({ queryKey: ['product', id], queryFn: () => fetchProduct(id), staleTime: 30_000 });

  // Remount per product so option, photo and quantity always start fresh.
  if (product) return <ProductView key={product.id} product={product} />;
  if (isPending) return <PageShell title={known?.name ?? 'Loading'}><LoadingProduct known={known} /></PageShell>;
  return (
    <PageShell title="Product not found">
      <div className="wrap py-20">
        <h1 className="title text-3xl">{isError ? 'This product didn’t load' : 'We don’t have this product any more'}</h1>
        <p className="mt-3 max-w-md text-lg text-gray-700">{isError ? 'Check your connection, then try again.' : 'It may have been removed or renamed. Try searching for it, or browse the shop.'}</p>
        <div className="mt-6 flex gap-3">
          {isError && <button type="button" onClick={() => refetch()} className="btn btn-ink">Try again</button>}
          <Link to="/shop" className="btn btn-line">Browse the shop</Link>
        </div>
      </div>
    </PageShell>
  );
};

export default ProductDetail;
