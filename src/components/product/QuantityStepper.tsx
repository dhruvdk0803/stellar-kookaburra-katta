import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuantityStepperProps {
  value: number;
  /** Called with whole numbers from `min` to `max` only. */
  onChange: (value: number) => void;
  label: string;
  min?: number;
  max?: number;
  size?: 'sm' | 'md';
  className?: string;
}

/** Minus / typed number / plus. With `min={0}` the minus at 1 becomes "remove". */
const QuantityStepper = ({ value, onChange, label, min = 1, max = 100, size = 'md', className }: QuantityStepperProps) => {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    const parsed = Math.floor(Number(text));
    const next = text.trim() !== '' && Number.isFinite(parsed) ? Math.min(max, Math.max(Math.max(1, min), parsed)) : value;
    setText(String(next));
    if (next !== value) onChange(next);
  };
  const button = cn(
    'flex shrink-0 items-center justify-center text-gray-900 transition-colors duration-150 hover:bg-gray-100 active:bg-gray-200 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent',
    size === 'sm' ? 'h-[2.625rem] w-10' : 'h-[2.875rem] w-11',
  );
  const removes = min === 0 && value === 1;

  return (
    <div role="group" aria-label={`Quantity of ${label}`} className={cn('inline-flex items-center overflow-hidden rounded-md border border-gray-300 bg-white', className)}>
      <button type="button" className={button} disabled={value <= min} aria-label={removes ? `Remove ${label}` : 'Decrease quantity'} onClick={() => onChange(value - 1)}>
        {removes ? <Trash2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label="Quantity"
        value={text}
        onChange={(event) => setText(event.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={commit}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); commit(); } }}
        className="h-10 w-full min-w-9 flex-1 bg-transparent text-center text-base font-semibold outline-none focus:bg-gray-100"
        style={{ width: '2.5rem' }}
      />
      <button type="button" className={button} disabled={value >= max} aria-label="Increase quantity" onClick={() => onChange(value + 1)}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
};

export default QuantityStepper;
