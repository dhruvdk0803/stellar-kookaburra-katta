import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { signIn } from '@/api/auth';
import AuthLayout from '@/components/auth/AuthLayout';
import GoogleButton from '@/components/auth/GoogleButton';
import PasswordField from '@/components/auth/PasswordField';
import { useAuth } from '@/contexts/AuthContext';
import { nextPathFrom } from '@/lib/authNext';
import { getErrorMessage } from '@/lib/errors';

const Login = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, refresh } = useAuth();
  const nextPath = nextPathFrom(params);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(params.get('error') === 'google' ? 'Google sign-in didn’t finish. Try again, or use your email.' : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate(nextPath, { replace: true });
  }, [user, navigate, nextPath]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signIn(email.trim(), password);
      await refresh();
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Sign in" heading="Sign in">
      <GoogleButton nextPath={nextPath} />
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block font-medium">Email</label>
          <input id="login-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="field h-12" />
        </div>
        <PasswordField id="login-password" label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
        {error && <p role="alert" className="rounded-md bg-destructive/10 px-3.5 py-2.5 font-medium text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-ink h-12 w-full text-lg">{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-3">
        <Link to="/forgot-password" className="link">Forgot password</Link>
        <Link to={`/register${params.size ? `?${params}` : ''}`} className="link">Create an account</Link>
      </p>
    </AuthLayout>
  );
};

export default Login;
