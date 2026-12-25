import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { resetPassword } from '@/api/auth';
import AuthLayout from '@/components/auth/AuthLayout';
import PasswordField from '@/components/auth/PasswordField';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/lib/errors';

const ResetPassword = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { refresh } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!token) {
    return (
      <AuthLayout title="Reset your password" heading="This link isn’t complete" intro="Open the newest link from your email again, or ask for another one.">
        <Link to="/forgot-password" className="btn btn-ink">Send a new link</Link>
      </AuthLayout>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirm) { setError('The two passwords don’t match.'); return; }
    setBusy(true);
    setError('');
    try {
      await resetPassword(token, password);
      await refresh();
      toast.success('Password changed. Your other devices are signed out.');
      navigate('/account', { replace: true });
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Choose a new password" heading="Choose a new password">
      <form onSubmit={submit} className="space-y-4">
        <PasswordField id="reset-password" label="New password" autoComplete="new-password" minLength={8} hint="At least 8 characters." value={password} onChange={setPassword} />
        <PasswordField id="reset-confirm" label="Type it again" autoComplete="new-password" minLength={8} value={confirm} onChange={setConfirm} />
        {error && <p role="alert" className="rounded-md bg-destructive/10 px-3.5 py-2.5 font-medium text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-ink h-12 w-full text-lg">{busy ? 'Saving…' : 'Save password'}</button>
      </form>
      <Link to="/forgot-password" className="link mt-6 inline-block">Send a new link</Link>
    </AuthLayout>
  );
};

export default ResetPassword;
