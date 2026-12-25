import { useRef } from 'react';
import { Expand } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { handleImageError } from '@/lib/productImages';
import { cn } from '@/lib/utils';
import ProductImage from './ProductImage';

interface ProductGalleryProps {
  images: string[];
  selected: string;
  onSelect: (image: string) => void;
  name: string;
}

const ProductGallery = ({ images, selected, onSelect, name }: ProductGalleryProps) => {
  const index = Math.max(0, images.indexOf(selected));
  const touchStart = useRef<number | null>(null);
  const step = (by: number) => onSelect(images[(index + by + images.length) % images.length]);

  return (
    <div className="flex flex-col gap-3 lg:flex-row-reverse">
      <div className="relative min-w-0 flex-1">
        <Dialog>
          <DialogTrigger
            aria-label={`Enlarge photo of ${name}`}
            className="group block aspect-square w-full cursor-zoom-in overflow-hidden rounded-md bg-tile p-6 sm:p-10"
            onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
            onTouchEnd={(event) => {
              const start = touchStart.current;
              touchStart.current = null;
              if (start === null || images.length < 2) return;
              const moved = event.changedTouches[0].clientX - start;
              if (Math.abs(moved) > 45) { event.preventDefault(); step(moved < 0 ? 1 : -1); }
            }}
          >
            <ProductImage src={selected} alt={name} eager full />
            <span className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-md bg-white text-gray-700 group-hover:text-gray-900"><Expand aria-hidden="true" className="h-4 w-4" /></span>
          </DialogTrigger>
          <DialogContent className="flex h-[92dvh] w-[96vw] max-w-6xl flex-col gap-0 p-0">
            <DialogTitle className="truncate border-b border-gray-200 px-5 py-4 pr-14 text-lg font-semibold">{name}</DialogTitle>
            <DialogDescription className="sr-only">Full size photo. Scroll to see all of it.</DialogDescription>
            <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-4 sm:p-8">
              <img src={selected} alt={name} onError={handleImageError} className="mx-auto h-auto max-w-full sm:min-h-full sm:object-contain" />
            </div>
          </DialogContent>
        </Dialog>
        {images.length > 1 && (
          <p className="absolute bottom-3 left-3 rounded-md bg-white px-2.5 py-1 text-sm font-medium" aria-live="polite">{index + 1} of {images.length}</p>
        )}
      </div>

      {images.length > 1 && (
        <ul className="no-scrollbar flex gap-2 overflow-x-auto p-0.5 lg:max-h-[38rem] lg:w-[4.75rem] lg:flex-col lg:overflow-y-auto">
          {images.map((image, position) => (
            <li key={image} className="shrink-0">
              <button
                type="button"
                aria-label={`Photo ${position + 1} of ${images.length}`}
                aria-current={image === selected}
                onClick={() => onSelect(image)}
                className={cn('block h-[4.5rem] w-[4.5rem] overflow-hidden rounded-md bg-tile p-1.5 ring-1 ring-inset ring-transparent transition-shadow duration-150', image === selected ? 'ring-2 ring-gray-900' : 'hover:ring-gray-400')}
              >
                <ProductImage src={image} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ProductGallery;
