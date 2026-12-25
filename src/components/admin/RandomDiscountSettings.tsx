import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Loader2, Percent } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { fetchDiscountSettings, saveDiscountSettings } from '@/api/admin';
import { formatDiscountPercent } from '@/lib/discounts';
import { getErrorMessage } from '@/lib/errors';
import {
  RANDOM_DISCOUNT_MAX_PERCENT,
  validateRandomDiscountInput,
} from '@/lib/randomDiscountForm';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

/**
 * Admin card for the Automatic Random Discount. The percent each cart gets is decided by the server
 * between these two bounds; nothing here is ever sent by the storefront.
 */
const RandomDiscountSettings = () => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [enabled, setEnabled] = useState(true);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [fieldError, setFieldError] = useState<{ field: 'min' | 'max'; error: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const settings = await fetchDiscountSettings();
      setEnabled(settings.enabled);
      setMin(String(settings.min_percent));
      setMax(String(settings.max_percent));
      setFieldError(null);
      setState({ status: 'ready' });
    } catch (error) {
      setState({ status: 'error', message: getErrorMessage(error) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    const result = validateRandomDiscountInput({ min, max });
    if (result.ok === false) {
      setFieldError({ field: result.field, error: result.error });
      toast.error(result.error);
      return;
    }
    setFieldError(null);
    setSaving(true);
    try {
      await saveDiscountSettings({ enabled, min_percent: result.min_percent, max_percent: result.max_percent });
      setMin(String(result.min_percent));
      setMax(String(result.max_percent));
      toast.success(
        enabled
          ? `Saved. Carts now get a random discount of ${formatDiscountPercent(result.min_percent)} to ${formatDiscountPercent(result.max_percent)}.`
          : 'Saved. The automatic random discount is switched off.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="max-w-2xl border-gray-200 shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Percent className="h-5 w-5 text-primary" aria-hidden="true" />
          Automatic Random Discount
        </CardTitle>
        <CardDescription>
          Each customer gets their own random discount between the minimum and maximum, decided by the server. It
          goes up with every item added to the cart and down when items are removed. No minimum order.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {state.status === 'loading' && (
          <div className="flex items-center gap-2 text-sm text-gray-500" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading settings…
          </div>
        )}

        {state.status === 'error' && (
          <div className="space-y-3" role="alert">
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{state.message}</span>
            </div>
            <Button type="button" variant="outline" onClick={() => void load()}>Try again</Button>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            <div className="flex items-center justify-between gap-4 rounded-md border border-gray-100 p-3">
              <Label htmlFor="random-discount-enabled" className="cursor-pointer">
                <span className="block font-medium">Enabled</span>
                <span className="block text-sm font-normal text-gray-500">
                  {enabled ? 'Customers get an automatic random discount.' : 'No automatic discount is applied.'}
                </span>
              </Label>
              <Switch id="random-discount-enabled" checked={enabled} onCheckedChange={setEnabled} disabled={saving} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="random-discount-min">Minimum %</Label>
                <Input
                  id="random-discount-min"
                  inputMode="decimal"
                  value={min}
                  onChange={(e) => setMin(e.target.value)}
                  disabled={saving}
                  aria-invalid={fieldError?.field === 'min'}
                  placeholder="e.g. 0.5"
                />
                {fieldError?.field === 'min' && <p className="text-sm text-red-600">{fieldError.error}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="random-discount-max">Maximum %</Label>
                <Input
                  id="random-discount-max"
                  inputMode="decimal"
                  value={max}
                  onChange={(e) => setMax(e.target.value)}
                  disabled={saving}
                  aria-invalid={fieldError?.field === 'max'}
                  placeholder={`up to ${RANDOM_DISCOUNT_MAX_PERCENT}`}
                />
                {fieldError?.field === 'max' && <p className="text-sm text-red-600">{fieldError.error}</p>}
              </div>
            </div>
            <p className="text-sm text-gray-500">
              Both values must be above 0%, at most {RANDOM_DISCOUNT_MAX_PERCENT}%, with up to 2 decimals, and the
              minimum cannot exceed the maximum.
            </p>

            <Button type="button" onClick={() => void save()} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Saving…
                </>
              ) : (
                'Save'
              )}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default RandomDiscountSettings;
