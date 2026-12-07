/**
 * TanStack Query hooks for the price tracker.
 *
 * All of this feature's state is the server's: the prices are whatever the last
 * check read, and the app only ever displays them. So there is no store — one
 * cached list, and mutations that write the server's answer back into it.
 */
import { useAuth } from '@/context/AuthContext';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as api from './priceTrackerApi';
import type { TrackedProduct } from './types';

export const priceKeys = {
  all: ['price-tracker'] as const,
  products: () => [...priceKeys.all, 'products'] as const,
};

export function useTrackedProducts() {
  const { token } = useAuth();
  return useQuery<TrackedProduct[]>({
    queryKey: priceKeys.products(),
    queryFn: () => api.listProducts(token),
    enabled: !!token,
  });
}

/** Puts one product into the cached list, replacing its old row if present. */
function useUpsert() {
  const client = useQueryClient();
  return (product: TrackedProduct) =>
    client.setQueryData<TrackedProduct[]>(priceKeys.products(), (rows = []) =>
      rows.some((row) => row.id === product.id)
        ? rows.map((row) => (row.id === product.id ? product : row))
        : [product, ...rows]
    );
}

export function useTrackProduct() {
  const { token } = useAuth();
  const upsert = useUpsert();
  return useMutation({
    mutationFn: ({ link, days }: { link: string; days: number }) =>
      api.trackProduct(token, link, days),
    onSuccess: ({ product }) => upsert(product),
  });
}

export function useExtendProduct() {
  const { token } = useAuth();
  const upsert = useUpsert();
  return useMutation({
    mutationFn: ({ id, days }: { id: string; days: number }) => api.extendProduct(token, id, days),
    onSuccess: upsert,
  });
}

export function useRefreshProduct() {
  const { token } = useAuth();
  const client = useQueryClient();
  const upsert = useUpsert();
  return useMutation({
    mutationFn: (id: string) => api.refreshProduct(token, id),
    onSuccess: upsert,
    // A failed check is recorded on the product server-side; refetch so the
    // card shows that instead of the state from before the attempt.
    onError: () => client.invalidateQueries({ queryKey: priceKeys.products() }),
  });
}

export function useRemoveProduct() {
  const { token } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.removeProduct(token, id),
    onSuccess: (_void, id) =>
      client.setQueryData<TrackedProduct[]>(priceKeys.products(), (rows = []) =>
        rows.filter((row) => row.id !== id)
      ),
  });
}
