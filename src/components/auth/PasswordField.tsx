import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  hint?: string;
  minLength?: number;
}

const PasswordField = ({ id, label, value, onChange, autoComplete, hint, minLength }: PasswordFieldProps) => {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}</label>
      <div className="relative">
        <input id={id} type={shown ? 'text' : 'password'} required minLength={minLength} autoComplete={autoComplete} value={value} onChange={(event) => onChange(event.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} className="field h-12 pr-12" />
        <button type="button" onClick={() => setShown((current) => !current)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center text-gray-600 hover:text-gray-900">
          {shown ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-gray-600">{hint}</p>}
    </div>
  );
};

export default PasswordField;
