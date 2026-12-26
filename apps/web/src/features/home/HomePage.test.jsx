import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { HeroBanner } from './HeroBanner';
import { MovieCard } from './MovieCard';
import { MovieSection } from './MovieSection';
import { Header } from '@/components/layout/Header';
import { NotFoundPage } from '@/features/error/NotFoundPage';
import mockMovies from '@/api/__mocks__/movies.json';

describe('HomePage & Layout components', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('switches featured movie in HeroBanner via side arrows and pagination dots with slide direction', () => {
    const featured = mockMovies.filter((m) => m.featured);

    const { container } = render(
      <MemoryRouter>
        <HeroBanner featuredMovies={featured} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: featured[0].title })).toBeInTheDocument();
    expect(container.querySelector('.hero-slide-next, .hero-slide-prev')).toBeNull();

    // Switch via side arrow buttons
    fireEvent.click(screen.getByRole('button', { name: 'Phim nổi bật tiếp theo' }));
    expect(screen.getByRole('heading', { name: featured[1].title })).toBeInTheDocument();
    expect(container.querySelector('.hero-slide-next')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Phim nổi bật trước' }));
    expect(screen.getByRole('heading', { name: featured[0].title })).toBeInTheDocument();
    expect(container.querySelector('.hero-slide-prev')).not.toBeNull();

    // Switch via pagination dot
    fireEvent.click(
      screen.getByRole('button', { name: `Xem phim nổi bật 2: ${featured[1].title}` })
    );
    expect(screen.getByRole('heading', { name: featured[1].title })).toBeInTheDocument();
    expect(container.querySelector('.hero-slide-next')).not.toBeNull();
  });

  it('renders MovieCard with lazy poster, fixed dimensions, and alt text', () => {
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
    // Without a showtime on sale the API sends no price, and the card must not make one up.
    expect(screen.queryByText(/₫/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chọn suất chiếu/i })).toBeInTheDocument();
  });

  it('shows the lowest price of a movie on sale', () => {
    render(<MemoryRouter><MovieCard movie={{ ...mockMovies[0], minPriceVnd: 85000 }} /></MemoryRouter>);
    expect(screen.getByText(/^Từ 85\.000/)).toBeInTheDocument();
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

  it('auto-advances HeroBanner every 4.5s and pauses on hover', () => {
    vi.useFakeTimers();
    const featured = mockMovies.filter((m) => m.featured);

    render(
      <MemoryRouter>
        <HeroBanner featuredMovies={featured} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: featured[0].title })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.getByRole('heading', { name: featured[1].title })).toBeInTheDocument();

    // Hovering pauses auto-advance; mouseLeave resumes
    const section = screen.getByRole('region', { name: 'Phim nổi bật' });
    fireEvent.mouseEnter(section);
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.getByRole('heading', { name: featured[1].title })).toBeInTheDocument();

    fireEvent.mouseLeave(section);
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.getByRole('heading', { name: featured[2].title })).toBeInTheDocument();

    vi.useRealTimers();
  });
});
