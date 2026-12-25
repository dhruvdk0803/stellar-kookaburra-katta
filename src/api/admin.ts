/** Everything the admin panel reads and writes. The server checks the admin role on each request. */
import type { Product } from '@/api/catalog';
import type { AdminOrderFields } from '@/lib/adminOrders';
import type { InsertError } from '@/lib/bulkImport';
import { api, ApiError } from './client';

export interface AdminProduct extends Omit<Product, 'categories'> {
  brand_id?: string | null;
  categories?: { name: string } | null;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  image_url?: string | null;
  display_order?: number | null;
  parent?: { name: string } | null;
}

export interface AdminBrand {
  id: string;
  name: string;
  slug: string;
  logo_url?: string | null;
  display_order?: number | null;
  is_active?: boolean | null;
}

export interface AdminOrderItem {
  id: string;
  quantity?: number | null;
  price?: number | string | null;
  variant_label?: string | null;
  product_name_snapshot?: string | null;
  product_image_snapshot?: string | null;
}

/** Columns added by later upgrades are optional: older orders have NULL there. */
export interface AdminOrder extends AdminOrderFields {
  id: string;
  user_id: string;
  created_at: string;
  customerName: string | null;
  address?: string | null;
  total_amount?: number | string | null;
  subtotal_amount?: number | string | null;
  shipping_amount?: number | string | null;
  discount_percent?: number | string | null;
  discount_amount?: number | string | null;
  contact_phone?: string | null;
  delivery_latitude?: number | string | null;
  delivery_longitude?: number | string | null;
  delivery_location_label?: string | null;
  inventory_issue?: boolean | null;
  order_items?: AdminOrderItem[] | null;
}

export interface AdminCustomer {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  role: string | null;
  created_at: string;
}

export const fetchAdminProducts = () => api<AdminProduct[]>('/admin/products');
export const fetchAdminCategories = () => api<AdminCategory[]>('/admin/categories');
export const fetchAdminBrands = () => api<AdminBrand[]>('/admin/brands');
export const fetchAdminCustomers = () => api<AdminCustomer[]>('/admin/customers');
export const fetchAdminOrders = () => api<AdminOrder[]>('/admin/orders');

export const setOrderStatus = (id: string, status: string) => api(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status } });

type Kind = 'products' | 'categories' | 'brands';
/** With an id it updates, without one it adds. */
const save = (kind: Kind) => (id: string | null, values: Record<string, unknown>) =>
  id ? api(`/admin/${kind}/${id}`, { method: 'PUT', body: values }) : api(`/admin/${kind}`, { method: 'POST', body: values });
export const saveProduct = save('products');
export const saveCategory = save('categories');
export const saveBrand = save('brands');
export const setProductLive = (id: string, live: boolean) => api(`/admin/products/${id}/live`, { method: 'PATCH', body: { is_active: live } });
export const deleteProduct = (id: string) => api(`/admin/products/${id}`, { method: 'DELETE' });
export const deleteCategory = (id: string) => api(`/admin/categories/${id}`, { method: 'DELETE' });
export const deleteBrandCatalog = (id: string) => api<{ products: number; categories: number }>(`/admin/brands/${id}`, { method: 'DELETE' });

/** Saves a batch whole or not at all. A refusal is returned, so the import can report it row by row. */
export async function importProducts(products: object[]): Promise<InsertError | null> {
  try {
    return (await api<{ error: InsertError | null }>('/admin/products/bulk', { method: 'POST', body: products })).error;
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) return { message: error.message };
    throw error;
  }
}

export interface DiscountSettings { enabled: boolean; min_percent: number; max_percent: number }
export const fetchDiscountSettings = () => api<DiscountSettings>('/admin/discounts');
export const saveDiscountSettings = (settings: DiscountSettings) => api<DiscountSettings>('/admin/discounts', { method: 'PUT', body: settings });

export async function uploadImage(file: File, folder: Kind): Promise<string> {
  if (file.size === 0 || file.size > 10 * 1024 * 1024) throw new Error('The image must be smaller than 10 MB.');
  const form = new FormData();
  form.append('file', file);
  return (await api<{ url: string }>(`/admin/uploads/${folder}`, { method: 'POST', body: form })).url;
}
