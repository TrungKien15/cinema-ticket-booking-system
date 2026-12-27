import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequestAll } from './client';

afterEach(() => vi.unstubAllGlobals());

describe('apiRequestAll', () => {
  it('reads every page of a list with its filters', async () => {
    const fetchMock = vi.fn(async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      return new Response(JSON.stringify({ success: true, data: [`item-${page}`], meta: { page, totalPages: 3 } }));
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(await apiRequestAll('/showtimes', { format: '2D' })).toEqual(['item-1', 'item-2', 'item-3']);
    for (const [url] of fetchMock.mock.calls) {
      expect(Object.fromEntries(new URL(url).searchParams)).toMatchObject({ format: '2D', pageSize: '100' });
    }
  });
});
