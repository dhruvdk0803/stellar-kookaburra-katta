/** Sign-in, sign-up and password requests. */
import { api } from './client';

export interface User {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  role: 'customer' | 'admin';
}

export const fetchMe = () => api<{ user: User | null; googleEnabled: boolean; onlinePayment: boolean }>('/auth/me');
export const signIn = (email: string, password: string) => api('/auth/login', { method: 'POST', body: { email, password } });
export const signOut = () => api('/auth/logout', { method: 'POST' });
/** With `needsConfirmation` the account opens once the customer follows the link in their email; otherwise they are signed in. */
export const signUp = (input: { name: string; email: string; password: string }) => api<{ needsConfirmation: boolean }>('/auth/register', { method: 'POST', body: input });
export const confirmEmail = (token: string) => api('/auth/confirm-email', { method: 'POST', body: { token } });
export const requestPasswordReset = (email: string) => api('/auth/forgot-password', { method: 'POST', body: { email } });
export const resetPassword = (token: string, password: string) => api('/auth/reset-password', { method: 'POST', body: { token, password } });
export const updateMyProfile = (profile: { name: string; phone: string }) => api<{ user: User }>('/auth/me', { method: 'PATCH', body: profile });
export const deleteMyAccount = () => api('/auth/me', { method: 'DELETE' });
/** A normal page visit, because Google shows its own page first. */
export const googleSignInUrl = (nextPath: string) => `/api/auth/google?next=${encodeURIComponent(nextPath)}`;
