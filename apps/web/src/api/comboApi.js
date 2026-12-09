import { queryOptions, useQuery } from '@tanstack/react-query';
import { USE_MOCK, apiRequest } from './client';
import mockCombos from './__mocks__/combos.json';

export const COMBOS_STALE_TIME_MS = 5 * 60 * 1000;

export function normalizeCombo(raw = {}) {
  return {
    id: raw.id,
    name: raw.name ?? '',
    description: raw.description ?? '',
    unitPriceVnd: Number(
      raw.unitPriceVnd ?? raw.unit_price_vnd ?? raw.priceVnd ?? raw.price_vnd ?? raw.price ?? 0
    ),
    category: raw.category ?? 'combo',
    badge: raw.badge ?? raw.tag ?? null,
    imageUrl: raw.imageUrl ?? raw.image_url ?? null,
    isAvailable: raw.isAvailable ?? raw.is_available ?? true,
  };
}

export async function getCombos() {
  if (USE_MOCK) {
    return mockCombos.map(normalizeCombo);
  }

  try {
    const res = await apiRequest('/combos');
    const list = res?.data ?? res;
    return Array.isArray(list) ? list.map(normalizeCombo) : [];
  } catch (err) {
    if (
      !err?.status &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return mockCombos.map(normalizeCombo);
    }
    throw err;
  }
}

export function combosQueryOptions() {
  return queryOptions({
    queryKey: ['combos'],
    queryFn: getCombos,
    staleTime: COMBOS_STALE_TIME_MS,
  });
}

export function useCombos() {
  return useQuery(combosQueryOptions());
}
