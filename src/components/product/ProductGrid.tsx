import type { ProductSummary } from '@/api/catalog';
import { cn } from '@/lib/utils';
import ProductCard from './ProductCard';

interface ProductGridProps {
  products?: ProductSummary[];
  /** While loading, this many placeholders hold the layout. */
  placeholders?: number;
  className?: string;
  eagerCount?: number;
}

const ProductGrid = ({ products, placeholders = 8, className, eagerCount = 0 }: ProductGridProps) => (
  <ul aria-busy={!products} className={cn('grid grid-cols-2 gap-x-3 gap-y-9 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-11', className)}>
    {products
      ? products.map((product, index) => <li key={product.id} className="min-w-0"><ProductCard product={product} eager={index < eagerCount} /></li>)
      : Array.from({ length: placeholders }, (_, index) => (
        <li key={index} aria-hidden="true">
          <div className="shimmer aspect-square" />
          <div className="shimmer mt-3 h-4 w-1/3" />
          <div className="shimmer mt-2 h-11 w-11/12" />
          <div className="shimmer mt-3 h-6 w-1/4" />
          <div className="shimmer mt-3 h-11 w-full" />
        </li>
      ))}
  </ul>
);

export default ProductGrid;
