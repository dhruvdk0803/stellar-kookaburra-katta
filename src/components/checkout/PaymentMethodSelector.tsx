import { useId } from 'react';
import { CreditCard, QrCode, type LucideIcon } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { PAYMENT_METHOD_LABELS, UPI_ON_DELIVERY_DESCRIPTION, type PaymentMethod } from '@/lib/paymentMethods';

interface PaymentMethodSelectorProps {
  value: PaymentMethod;
  onChange: (value: PaymentMethod) => void;
  labelledBy: string;
  /** Which methods the shop can take right now. */
  available: readonly PaymentMethod[];
  disabled?: boolean;
  className?: string;
}

const OPTIONS: { value: PaymentMethod; title: string; description: string; icon: LucideIcon }[] = [
  { value: 'razorpay', title: 'Pay online now', description: 'Card, UPI, net banking or wallet, through Razorpay.', icon: CreditCard },
  { value: 'upi_on_delivery', title: PAYMENT_METHOD_LABELS.upi_on_delivery, description: UPI_ON_DELIVERY_DESCRIPTION, icon: QrCode },
];

const isPaymentMethod = (value: string): value is PaymentMethod => OPTIONS.some((option) => option.value === value);

/** Two-card radio group (arrow keys move between options). There is deliberately no cash option. */
const PaymentMethodSelector = ({ value, onChange, labelledBy, available, disabled = false, className }: PaymentMethodSelectorProps) => {
  const baseId = useId();
  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => { if (isPaymentMethod(next)) onChange(next); }}
      disabled={disabled}
      aria-labelledby={labelledBy}
      className={cn('grid gap-3 sm:grid-cols-2', className)}
    >
      {OPTIONS.filter((option) => available.includes(option.value)).map(({ value: option, title, description, icon: Icon }) => {
        const id = `${baseId}-${option}`;
        return (
          <label
            key={option}
            htmlFor={id}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-md border p-4 transition-colors duration-150',
              value === option ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-300 hover:border-gray-900',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <RadioGroupItem value={option} id={id} aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} className="mt-1 shrink-0" />
            <span className="min-w-0 flex-1 leading-snug">
              <span id={`${id}-title`} className="block font-semibold">{title}</span>
              <span id={`${id}-text`} className="mt-1 block text-gray-600">{description}</span>
            </span>
            <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-gray-700" />
          </label>
        );
      })}
    </RadioGroup>
  );
};

export default PaymentMethodSelector;
