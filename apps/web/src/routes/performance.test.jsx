import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveManualChunk } from '../../chunkStrategy.js';
import { ComboCard } from '../features/booking/combo-selection/ComboCard.jsx';
import { QRCodeDisplay } from '../features/booking/confirmation/QRCodeDisplay.jsx';
import { HeroBanner } from '../features/home/HeroBanner.jsx';
import { MovieCard } from '../features/home/MovieCard.jsx';
import { SearchAutocomplete } from '../features/movies/SearchAutocomplete.jsx';
import { router } from './index.jsx';

vi.mock('@/api/movieApi', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useMovies: () => ({
      data: [
        {
          id: 'mov-perf-1',
          title: 'Địa Đạo: Mặt Trời Trong Bóng Tối',
          posterUrl: '/posters/dia-dao.svg',
          ageRating: 'T16',
          genres: ['Lịch sử'],
          cast: ['Thái Hòa'],
          formats: ['2D'],
        },
      ],
      isLoading: false,
    }),
  };
});

describe('Front-end Performance & Lazy Loading (Ng3.4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('configures lazy loaders on all secondary customer, auth, and admin routes', () => {
    const adminRoute = router.routes.find((r) => r.path === '/admin');
    const rootRoute = router.routes.find((r) => r.path === '/');

    expect(typeof adminRoute?.lazy).toBe('function');
    for (const child of adminRoute?.children || []) {
      expect(typeof child.lazy).toBe('function');
    }

    const expectedLazyPaths = [
      'movies',
      'movies/:movieId',
      'booking/payment-return',
      'booking/confirmation/:bookingCode',
      'booking/:showtimeId',
      'lookup',
      'login',
      'register',
      'verify-email',
      '*',
    ];

    for (const routePath of expectedLazyPaths) {
      const child = rootRoute?.children?.find((r) => r.path === routePath);
      expect(child, `Route ${routePath} should exist`).toBeDefined();
      expect(typeof child?.lazy).toBe('function');
    }
  });

  it('keeps the home index route eager for fastest initial LCP', () => {
    const rootRoute = router.routes.find((r) => r.path === '/');
    const indexRoute = rootRoute?.children?.find((r) => r.index === true);

    expect(indexRoute).toBeDefined();
    expect(indexRoute?.lazy).toBeUndefined();
    expect(indexRoute?.element).toBeDefined();
    expect(typeof indexRoute?.loader).toBe('function');
  });

  it('sets lazy loading, async decoding, and explicit dimensions on MovieCard posters', () => {
    render(
      <MemoryRouter>
        <MovieCard
          movie={{
            id: 'mov-1',
            title: 'Mưa Đỏ',
            posterUrl: '/posters/mua-do.svg',
            ageRating: 'T16',
            genres: ['Chiến tranh'],
            formats: ['2D'],
            durationMinutes: 120,
            releaseDate: '2026-12-01',
            status: 'now_showing',
            basePrice: 95000,
          }}
        />
      </MemoryRouter>,
    );

    const img = screen.getByRole('img', { name: 'Poster phim Mưa Đỏ' });
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('width', '400');
    expect(img).toHaveAttribute('height', '600');
  });

  it('prioritizes HeroBanner spotlight poster as eager high-priority LCP image', () => {
    render(
      <MemoryRouter>
        <HeroBanner
          featuredMovies={[
            {
              id: 'mov-1',
              title: 'Địa Đạo',
              posterUrl: '/posters/dia-dao.svg',
              ageRating: 'T16',
              genres: ['Lịch sử'],
              durationMinutes: 128,
              synopsis: 'Phim nổi bật.',
            },
          ]}
        />
      </MemoryRouter>,
    );

    const img = screen.getByRole('img', { name: 'Poster phim Địa Đạo' });
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('width', '400');
    expect(img).toHaveAttribute('height', '600');
  });

  it('sets lazy loading and explicit 80x80 dimensions on ComboCard images', () => {
    render(
      <ComboCard
        combo={{
          id: 'cb-1',
          name: 'Combo Bắp Ngọt',
          description: '1 Bắp + 1 Nước',
          unitPriceVnd: 85000,
          imageUrl: '/posters/combo.svg',
          isAvailable: true,
        }}
        quantity={0}
        onQuantityChange={() => {}}
      />,
    );

    const img = screen.getByRole('img', { name: 'Combo Bắp Ngọt' });
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('width', '80');
    expect(img).toHaveAttribute('height', '80');
  });

  it('sets lazy loading and async decoding on SearchAutocomplete poster thumbnails', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SearchAutocomplete inputId="perf-search" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Địa Đạo' } });

    await screen.findByRole('listbox');
    const thumb = container.querySelector('ul img');
    expect(thumb).not.toBeNull();
    expect(thumb).toHaveAttribute('loading', 'lazy');
    expect(thumb).toHaveAttribute('decoding', 'async');
    expect(thumb).toHaveAttribute('width', '36');
    expect(thumb).toHaveAttribute('height', '54');
  });

  it('sets explicit width, height, and async decoding on QRCodeDisplay images', () => {
    render(
      <QRCodeDisplay
        ticket={{
          bookingCode: 'CINPERF1',
          qrImageUrl: 'data:image/png;base64,ZmFrZQ==',
        }}
      />,
    );

    const img = screen.getByRole('img', { name: /CINPERF1/ });
    expect(img).toHaveAttribute('width', '176');
    expect(img).toHaveAttribute('height', '176');
    expect(img).toHaveAttribute('decoding', 'async');
  });

  it('splits React, TanStack Query, and Lucide into dedicated vendor chunks', () => {
    expect(resolveManualChunk('/repo/node_modules/react/index.js')).toBe('vendor-react');
    expect(resolveManualChunk('/repo/node_modules/react-dom/client.js')).toBe('vendor-react');
    expect(resolveManualChunk('/repo/node_modules/react-router/dist/index.mjs')).toBe(
      'vendor-react',
    );
    expect(resolveManualChunk('/repo/node_modules/@tanstack/react-query/build/index.js')).toBe(
      'vendor-query',
    );
    expect(resolveManualChunk('/repo/node_modules/lucide-react/dist/esm/lucide-react.js')).toBe(
      'vendor-icons',
    );
    expect(resolveManualChunk('/repo/apps/web/src/features/home/HomePage.jsx')).toBeUndefined();
  });
});
