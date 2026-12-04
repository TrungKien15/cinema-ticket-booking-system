import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HeroBanner } from './HeroBanner';
import { MovieCard } from './MovieCard';
import { MovieSection } from './MovieSection';
import { Header } from '@/components/layout/Header';
import { NotFoundPage } from '@/features/error/NotFoundPage';
import mockMovies from '@/api/__mocks__/movies.json';

describe('HomePage & Layout components', () => {
  it('switches featured movie in HeroBanner using next/prev buttons', () => {
    const featured = mockMovies.filter((m) => m.featured);

    render(
      <MemoryRouter>
        <HeroBanner featuredMovies={featured} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: featured[0].title })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Phim nổi bật tiếp theo' }));
    expect(screen.getByRole('heading', { name: featured[1].title })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Phim nổi bật trước' }));
    expect(screen.getByRole('heading', { name: featured[0].title })).toBeInTheDocument();
  });

  it('renders MovieCard with lazy poster, fixed dimensions, alt text, and VND price', () => {
    const movie = mockMovies[0];
    render(
      <MemoryRouter>
        <MovieCard movie={movie} />
      </MemoryRouter>
    );

    const poster = screen.getByAltText(`Poster phim ${movie.title}`);
    expect(poster).toHaveAttribute('loading', 'lazy');
    expect(poster).toHaveAttribute('width', '400');
    expect(poster).toHaveAttribute('height', '600');
    expect(screen.getByText(/95\.000/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chọn suất chiếu/i })).toBeInTheDocument();
  });

  it('renders upcoming MovieCard CTA as Xem thông tin', () => {
    const upcomingMovie = mockMovies.find((m) => m.status === 'upcoming');
    render(
      <MemoryRouter>
        <MovieCard movie={upcomingMovie} />
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /Xem thông tin/i })).toBeInTheDocument();
  });

  it('renders loading skeletons when MovieSection isLoading is true', () => {
    const { container } = render(
      <MemoryRouter>
        <MovieSection movies={[]} isLoading />
      </MemoryRouter>
    );

    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });

  it('toggles mobile navigation and mobile search in Header', () => {
    const testQueryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={testQueryClient}>
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
    expect(screen.getByRole('navigation', { name: 'Điều hướng di động' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mở tìm kiếm phim' }));
    expect(screen.queryByRole('navigation', { name: 'Điều hướng di động' })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Nhập tên phim, diễn viên...')).toBeInTheDocument();
  });

  it('renders NotFoundPage with 404 heading and home link', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Không tìm thấy trang này' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Về trang chủ/i })).toHaveAttribute('href', '/');
  });
});
