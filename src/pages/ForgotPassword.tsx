import { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestPasswordReset } from '@/api/auth';
import AuthLayout from '@/components/auth/AuthLayout';
import { getErrorMessage } from '@/lib/errors';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthLayout title="Check your email" heading="Check your email" intro={<>If <strong className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{email}</strong> has an account, a reset link is on its way.</>}>
        <Link to="/login" className="btn btn-ink">Back to sign in</Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Reset your password" heading="Reset your password" intro="Enter your email and we’ll send you a link to choose a new one.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="forgot-email" className="mb-1.5 block font-medium">Email</label>
          <input id="forgot-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="field h-12" />
        </div>
        {error && <p role="alert" className="rounded-md bg-destructive/10 px-3.5 py-2.5 font-medium text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-ink h-12 w-full text-lg">{busy ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <Link to="/login" className="link mt-6 inline-block">Back to sign in</Link>
    </AuthLayout>
  );
};

export default ForgotPassword;
