/**
 * Thin network layer for the price tracker. Every call goes through the app's
 * authenticated axios client and targets `${BASE_URL}/price-tracker`.
 */
import { apiClient } from '@/context/AuthContext';
import { BASE_URL } from '@/services/api';
import type { TrackedProduct, TrackResult } from './types';

// BASE_URL already ends with `/api`, so the feature root is `/api/price-tracker`.
const PRICES = `${BASE_URL}/price-tracker`;

type Token = string | null | undefined;

/** GET /products — everything tracked, newest first. */
export async function listProducts(token: Token): Promise<TrackedProduct[]> {
  const res = await apiClient(token).get(`${PRICES}/products`);
  return res.data.result as TrackedProduct[];
}

/**
 * POST /products — start tracking. `link` is sent as typed: the server finds
 * the URL inside it, so the sentence the Flipkart app's Share button copies
 * works as well as a bare link.
 */
export async function trackProduct(token: Token, link: string, days: number): Promise<TrackResult> {
  const res = await apiClient(token).post(`${PRICES}/products`, { url: link, days });
  return { product: res.data.result as TrackedProduct, created: res.data.created !== false };
}

/** PATCH /products/:id — track for `days` from now. */
export async function extendProduct(
  token: Token,
  id: string,
  days: number
): Promise<TrackedProduct> {
  const res = await apiClient(token).patch(`${PRICES}/products/${encodeURIComponent(id)}`, {
    days,
  });
  return res.data.result as TrackedProduct;
}

/** POST /products/:id/refresh — check the price now. */
export async function refreshProduct(token: Token, id: string): Promise<TrackedProduct> {
  const res = await apiClient(token).post(`${PRICES}/products/${encodeURIComponent(id)}/refresh`);
  return res.data.result as TrackedProduct;
}

/** DELETE /products/:id — stop tracking. */
export async function removeProduct(token: Token, id: string): Promise<void> {
  await apiClient(token).delete(`${PRICES}/products/${encodeURIComponent(id)}`);
}
