import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { signUp } from '@/api/auth';
import AuthLayout from '@/components/auth/AuthLayout';
import GoogleButton from '@/components/auth/GoogleButton';
import PasswordField from '@/components/auth/PasswordField';
import { useAuth } from '@/contexts/AuthContext';
import { nextPathFrom } from '@/lib/authNext';
import { getErrorMessage } from '@/lib/errors';

const Register = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, refresh } = useAuth();
  const nextPath = nextPathFrom(params);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (user) navigate(nextPath, { replace: true });
  }, [user, navigate, nextPath]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { needsConfirmation } = await signUp({ name: name.trim(), email: email.trim(), password });
      if (needsConfirmation) setSent(true);
      else await refresh();
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthLayout title="Check your email" heading="Check your email" intro={<>We sent a link to <strong className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{email}</strong>. Open it to finish creating your account.</>}>
        <p className="text-gray-700">Not there after a few minutes? Look in spam, or <button type="button" onClick={() => setSent(false)} className="link">try another email</button>.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create an account" heading="Create an account" intro="Track orders and check out faster next time.">
      <GoogleButton nextPath={nextPath} />
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="register-name" className="mb-1.5 block font-medium">Full name</label>
          <input id="register-name" required maxLength={60} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="field h-12" />
        </div>
        <div>
          <label htmlFor="register-email" className="mb-1.5 block font-medium">Email</label>
          <input id="register-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="field h-12" />
        </div>
        <PasswordField id="register-password" label="Password" autoComplete="new-password" minLength={8} hint="At least 8 characters." value={password} onChange={setPassword} />
        {error && <p role="alert" className="rounded-md bg-destructive/10 px-3.5 py-2.5 font-medium text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-ink h-12 w-full text-lg">{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="mt-6">Already have one? <Link to={`/login${params.size ? `?${params}` : ''}`} className="link">Sign in</Link></p>
    </AuthLayout>
  );
};

export default Register;
