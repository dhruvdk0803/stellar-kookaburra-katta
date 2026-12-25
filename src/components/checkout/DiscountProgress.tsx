import { Loader2, Tag } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getDiscountBanner } from '@/lib/checkout';

interface DiscountProgressProps {
  /** Server-decided percent from useCartDiscount (the previous cart's value while loading). */
  percent: number;
  isLoading: boolean;
  hasItems: boolean;
  /** `card`: full banner (cart). `inline`: one compact line (checkout summary). */
  variant?: 'card' | 'inline';
  className?: string;
}

/**
 * Banner for the automatic random discount. The server picks the percent for
 * the current cart, so there is no tier or minimum order to advertise. Renders
 * nothing when there is no discount to talk about.
 */
const DiscountProgress = ({ percent, isLoading, hasItems, variant = 'card', className }: DiscountProgressProps) => {
  const banner = getDiscountBanner(percent, { isLoading, hasItems });
  if (!banner) return null;
  const Icon = banner.status === 'loading' ? Loader2 : Tag;

  return (
    <div className={cn('flex items-start gap-2.5', variant === 'card' && 'rounded-md bg-signal px-4 py-3', className)} aria-live="polite">
      <Icon aria-hidden="true" className={cn('mt-0.5 h-5 w-5 shrink-0', banner.status === 'loading' && 'animate-spin')} />
      <p className="min-w-0 leading-snug [overflow-wrap:anywhere]">
        <span className="font-semibold">{banner.message}</span>
        {variant === 'card' && banner.hint && <span className="block">{banner.hint}.</span>}
      </p>
    </div>
  );
};

export default DiscountProgress;
