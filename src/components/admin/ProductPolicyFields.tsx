import { useId } from 'react';
import { POLICY_MAX_LENGTH } from '@/lib/policies';
import { FormField } from './ui';

interface ProductPolicyFieldsProps {
  returnPolicy: string;
  replacementPolicy: string;
  onReturnPolicyChange: (value: string) => void;
  onReplacementPolicyChange: (value: string) => void;
}

/** Plain text per product; line breaks are kept on the product page. */
const ProductPolicyFields = ({ returnPolicy, replacementPolicy, onReturnPolicyChange, onReplacementPolicyChange }: ProductPolicyFieldsProps) => {
  const id = useId();
  const hint = (value: string, empty: string) => (value ? `${value.length} of ${POLICY_MAX_LENGTH} characters` : empty);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Return policy" htmlFor={`${id}-return`} hint={hint(returnPolicy, 'Empty: the shop’s return policy is shown.')}>
        <textarea id={`${id}-return`} rows={5} maxLength={POLICY_MAX_LENGTH} value={returnPolicy} onChange={(event) => onReturnPolicyChange(event.target.value)} className="field resize-y" />
      </FormField>
      <FormField label="Replacement policy" htmlFor={`${id}-replacement`} hint={hint(replacementPolicy, 'Empty: a short note about damaged items is shown.')}>
        <textarea id={`${id}-replacement`} rows={5} maxLength={POLICY_MAX_LENGTH} value={replacementPolicy} onChange={(event) => onReplacementPolicyChange(event.target.value)} className="field resize-y" />
      </FormField>
    </div>
  );
};

export default ProductPolicyFields;
