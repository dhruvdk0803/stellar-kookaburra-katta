import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchMe, signOut as requestSignOut, type User } from '@/api/auth';
import { clearCheckoutDraft } from '@/lib/checkoutDraft';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  googleEnabled: boolean;
  /** False while the shop has no payment gateway; only UPI on Delivery is offered then. */
  onlinePayment: boolean;
  /** Call after signing in or changing details. */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null, isLoading: true, googleEnabled: false, onlinePayment: false, refresh: async () => {}, signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

const ME = ['me'] as const;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const client = useQueryClient();
  // Checked again when the customer returns to the tab, so signing in or out in one tab reaches the others.
  const { data, isPending } = useQuery({ queryKey: ME, queryFn: fetchMe, staleTime: 60_000, refetchOnWindowFocus: true });
  const user = data?.user ?? null;
  const userId = user?.id;

  const refresh = useCallback(async () => { await client.refetchQueries({ queryKey: ME }); }, [client]);
  const signOut = useCallback(async () => {
    await requestSignOut();
    client.setQueryData(ME, (current: typeof data) => ({ googleEnabled: current?.googleEnabled ?? false, onlinePayment: current?.onlinePayment ?? false, user: null }));
  }, [client]);

  // Nothing private may stay behind for the next person using this browser.
  useEffect(() => {
    if (userId) return () => { client.removeQueries({ queryKey: ['my-orders'] }); client.removeQueries({ queryKey: ['admin'] }); clearCheckoutDraft(); };
  }, [client, userId]);

  const value = useMemo(
    () => ({ user, isLoading: isPending, googleEnabled: data?.googleEnabled ?? false, onlinePayment: data?.onlinePayment ?? false, refresh, signOut }),
    [user, isPending, data?.googleEnabled, data?.onlinePayment, refresh, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
