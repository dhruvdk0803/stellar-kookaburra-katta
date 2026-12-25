import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchAdminBrands, fetchAdminCategories, fetchAdminCustomers, fetchAdminOrders, fetchAdminProducts, type AdminProduct } from '@/api/admin';

const options = { staleTime: 30_000, refetchOnWindowFocus: false } as const;

/** Each list loads on its own, so one failure never blanks the other screens. */
export const useAdminProducts = () => useQuery({ queryKey: ['admin', 'products'], queryFn: fetchAdminProducts, ...options });
export const useAdminCategories = () => useQuery({ queryKey: ['admin', 'categories'], queryFn: fetchAdminCategories, ...options });
export const useAdminBrands = () => useQuery({ queryKey: ['admin', 'brands'], queryFn: fetchAdminBrands, ...options });
export const useAdminCustomers = () => useQuery({ queryKey: ['admin', 'customers'], queryFn: fetchAdminCustomers, ...options });
/** Orders refresh every minute while the panel is open, so new ones appear by themselves. */
export const useAdminOrders = () => useQuery({ queryKey: ['admin', 'orders'], queryFn: fetchAdminOrders, ...options, refetchInterval: 60_000, refetchOnWindowFocus: true });

/** Reloads the admin lists and marks the public shop's cached copies as old. */
export const useRefreshAdmin = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries();
};

/**
 * Shows a saved product change in the list at once; `null` removes the row.
 * The full catalogue then reloads in the background.
 */
export const usePatchProduct = () => {
  const client = useQueryClient();
  return (id: string, values: Partial<AdminProduct> | null) => {
    client.setQueryData<AdminProduct[]>(['admin', 'products'], (rows) =>
      values ? rows?.map((row) => (row.id === id ? { ...row, ...values } : row)) : rows?.filter((row) => row.id !== id));
    void client.invalidateQueries();
  };
};
