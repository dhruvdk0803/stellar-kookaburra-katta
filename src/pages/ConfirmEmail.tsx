import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { confirmEmail } from '@/api/auth';
import AuthLayout from '@/components/auth/AuthLayout';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/lib/errors';

/** A button rather than automatic: some mail apps open links in advance, which would use the link up. */
const ConfirmEmail = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { refresh } = useAuth();
  const [error, setError] = useState(token ? '' : 'This link isn’t complete. Open it from your email again.');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await confirmEmail(token);
      await refresh();
      toast.success('Your account is ready');
      navigate('/account', { replace: true });
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Confirm your email" heading="Confirm your email" intro="One press and your account is ready.">
      {error && <p role="alert" className="mb-4 rounded-md bg-destructive/10 px-3.5 py-2.5 font-medium text-destructive">{error}</p>}
      {token && <button type="button" onClick={confirm} disabled={busy} className="btn btn-ink h-12 w-full text-lg">{busy ? 'Confirming…' : 'Confirm email'}</button>}
      <p className="mt-6 flex justify-between gap-6"><Link to="/login" className="link">Sign in</Link><Link to="/register" className="link">Create an account</Link></p>
    </AuthLayout>
  );
};

export default ConfirmEmail;
