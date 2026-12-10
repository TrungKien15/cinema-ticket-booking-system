import { describe, it, expect, vi, afterEach } from 'vitest';
import * as clientModule from './client';
import {
  COMBOS_STALE_TIME_MS,
  combosQueryOptions,
  getCombos,
  normalizeCombo,
} from './comboApi';

describe('comboApi (Ng2.3)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes both camelCase and snake_case combo payloads', () => {
    const camel = normalizeCombo({
      id: 'c1',
      name: 'Combo Solo',
      description: '1 bắp + 1 nước',
      unitPriceVnd: 85000,
      category: 'combo',
      badge: 'Phổ biến',
      imageUrl: 'https://example.com/c1.jpg',
      isAvailable: true,
    });

    expect(camel).toEqual({
      id: 'c1',
      name: 'Combo Solo',
      description: '1 bắp + 1 nước',
      unitPriceVnd: 85000,
      category: 'combo',
      badge: 'Phổ biến',
      imageUrl: 'https://example.com/c1.jpg',
      isAvailable: true,
    });

    const snake = normalizeCombo({
      id: 'c2',
      name: 'Combo Đôi',
      description: '1 bắp + 2 nước',
      unit_price_vnd: 135000,
      image_url: null,
      is_available: false,
      tag: 'Tiết kiệm',
    });

    expect(snake).toEqual({
      id: 'c2',
      name: 'Combo Đôi',
      description: '1 bắp + 2 nước',
      unitPriceVnd: 135000,
      category: 'combo',
      badge: 'Tiết kiệm',
      imageUrl: null,
      isAvailable: false,
    });
  });

  it('returns 5 normalized combos from mock data when getCombos is called in test/mock mode', async () => {
    const combos = await getCombos();
    expect(combos).toHaveLength(5);
    expect(combos[0]).toMatchObject({
      id: 'combo-solo',
      name: 'Combo Solo',
      unitPriceVnd: 85000,
      badge: 'Phổ biến',
      isAvailable: true,
    });
  });

  it('falls back gracefully if snake_case price_vnd or price fields are used', () => {
    expect(normalizeCombo({ id: 'a', price_vnd: '65000' }).unitPriceVnd).toBe(65000);
    expect(normalizeCombo({ id: 'b', price: 45000 }).unitPriceVnd).toBe(45000);
  });

  it('configures combosQueryOptions with ["combos"] key and 5-minute staleTime', () => {
    const opts = combosQueryOptions();
    expect(opts.queryKey).toEqual(['combos']);
    expect(opts.staleTime).toBe(COMBOS_STALE_TIME_MS);
    expect(opts.staleTime).toBe(300_000);
    expect(typeof opts.queryFn).toBe('function');
  });

  it('reads USE_MOCK client helper cleanly without throwing', async () => {
    expect(typeof clientModule.USE_MOCK).toBe('boolean');
    const combos = await getCombos();
    expect(combos.some((c) => c.id === 'combo-family' && c.unitPriceVnd === 245000)).toBe(true);
  });
});
