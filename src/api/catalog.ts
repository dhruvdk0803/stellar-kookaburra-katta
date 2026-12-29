/** Everything the shop reads about products. Pages never call the server directly. */
import type { Brand } from '@/lib/catalog';
import type { HomeCategoryRow, HomeProductRow } from '@/lib/homeCatalog';
import type { ProductList, ProductSummary, ProductVariant, ShopStart } from '@/lib/catalogList';
import { api, ApiError } from './client';

export type { ProductSummary, ProductVariant };

export interface Product extends ProductSummary {
  description?: string | null;
  specs?: Record<string, unknown> | null;
  is_active?: boolean | null;
  return_policy?: string | null;
  replacement_policy?: string | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  image_url?: string | null;
  display_order?: number | null;
}

export interface Review {
  id: string;
  product_id: string;
  rating: number;
  comment: string;
  created_at: string;
}

/** The whole live catalogue, in its small form. */
export const fetchCatalog = () => api<ProductList>('/catalog/list');
/** The first products of a shop page, with its filters. `query` is the page's own address query. */
export const fetchShopStart = (query: string) => api<ShopStart>(`/shop${query ? `?${query}` : ''}`);
export const fetchCategories = () => api<Category[]>('/categories');
/** Categories that currently hold products, with counts and a cover photo. */
export const fetchCategoryCards = () => api<HomeCategoryRow[]>('/categories/cards');
export const fetchBrandCards = () => api<Brand[]>('/brands/cards');
export const fetchRecentProducts = () => api<HomeProductRow[]>('/products/recent');

/** Quick header search on product names; the server understands Hindi words too. */
export const searchProducts = (query: string, limit = 6) =>
  api<ProductSummary[]>(`/search?q=${encodeURIComponent(query.slice(0, 100))}&limit=${limit}`);

/** null when the product does not exist or is hidden. */
export async function fetchProduct(id: string): Promise<Product | null> {
  try {
    return await api<Product>(`/products/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

export const fetchRelatedProducts = (id: string) => api<ProductSummary[]>(`/products/${id}/related`);
export const fetchProductsByIds = async (ids: string[]): Promise<ProductSummary[]> =>
  ids.length ? api<ProductSummary[]>(`/products?ids=${ids.join(',')}`) : [];

export const fetchReviews = (productId: string) => api<Review[]>(`/products/${productId}/reviews`);
export const createReview = (productId: string, review: { rating: number; comment: string }) =>
  api<Review>(`/products/${productId}/reviews`, { method: 'POST', body: review });
