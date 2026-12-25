import { getThumbnail, handleImageError } from '@/lib/productImages';
import { cn } from '@/lib/utils';

interface ProductImageProps {
  src: string;
  alt?: string;
  className?: string;
  /** True for images visible on arrival; everything else loads as it nears the screen. */
  eager?: boolean;
  /** The original file, for the large product photo. Cards and lists use the small copy. */
  full?: boolean;
}

/** Product photo on the shared tile. Multiply blending drops the photo's white background into it. */
const ProductImage = ({ src, alt = '', className, eager = false, full = false }: ProductImageProps) => {
  const shown = full ? src : getThumbnail(src);
  return (
    <img
      key={shown}
      src={shown}
      alt={alt}
      width={480}
      height={480}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={(event) => {
        const image = event.currentTarget;
        // No small copy yet: use the original once, then the placeholder.
        if (shown !== src && !image.dataset.original) {
          image.dataset.original = 'true';
          image.src = src;
        } else handleImageError(event);
      }}
      className={cn('h-full w-full object-contain mix-blend-multiply', className)}
    />
  );
};

export default ProductImage;
