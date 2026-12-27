import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { MoviesPage } from './MoviesPage';
import { MovieDetailPage } from './MovieDetailPage';

function renderWithRouter(ui, initialEntry, routePath) {
  const testQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={testQueryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={routePath} element={ui} />
          <Route path="/booking/:showtimeId" element={<div>Booking Page Mock</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('MoviesPage & MovieDetailPage (Ng1.3)', () => {
  it('renders movies and clickable showtime links on MoviesPage', async () => {
    renderWithRouter(<MoviesPage />, '/movies', '/movies');

    expect(
      await screen.findByRole('heading', { name: /Địa Đạo: Mặt Trời Trong Bóng Tối/i })
    ).toBeInTheDocument();

    const showtimeLink = screen.getByRole('link', { name: /09:30.*2D/i });
    expect(showtimeLink).toHaveAttribute(
      'href',
      '/booking/66666666-6666-4666-8666-666666666601'
    );
    // The buttons mix days and cinemas, so each one names both.
    expect(showtimeLink).toHaveTextContent(/\d{2}\/\d{2}\/\d{4}/);
    expect(showtimeLink).toHaveTextContent(/CGV|BHD|Galaxy|Lotte|Rạp|Cinema/);
  });

  it('filters movies on MoviesPage by format, cinema, date, and slot', async () => {
    renderWithRouter(<MoviesPage />, '/movies', '/movies');
    await screen.findByRole('heading', { name: /Địa Đạo: Mặt Trời Trong Bóng Tối/i });

    fireEvent.change(screen.getByLabelText('Định dạng'), { target: { value: 'IMAX' } });

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Vây Hãm/i })).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: /Dune: Hành Tinh Cát/i })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Xóa bộ lọc/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Vây Hãm/i })).toBeInTheDocument();
    });
  });

  it('shows empty state on MoviesPage when no movies match filters', async () => {
    renderWithRouter(<MoviesPage />, '/movies?q=KhongCoPhimNay', '/movies');

    expect(
      await screen.findByRole('heading', { name: 'Không tìm thấy phim phù hợp' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xem tất cả phim/i }));
    expect(
      await screen.findByRole('heading', { name: /Địa Đạo: Mặt Trời Trong Bóng Tối/i })
    ).toBeInTheDocument();
  });

  it('renders MovieDetailPage with full metadata and grouped showtimes by cinema', async () => {
    renderWithRouter(<MovieDetailPage />, '/movies/mov-001', '/movies/:movieId');

    expect(
      await screen.findByRole('heading', { level: 1, name: /Địa Đạo: Mặt Trời Trong Bóng Tối/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Bùi Thạc Chuyên/)).toBeInTheDocument();
    expect(screen.getByText(/Thái Hòa, Quang Tuấn, Hồ Thu Anh/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sao chép link chia sẻ/i })).toBeInTheDocument();

    expect(await screen.findByRole('heading', { name: 'CinemaHub Nguyễn Văn Cừ' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'CinemaHub Thủ Đức' })).toBeInTheDocument();
  });

  it('filters showtimes inside MovieDetailPage and handles empty showtime filter', async () => {
    renderWithRouter(<MovieDetailPage />, '/movies/mov-001', '/movies/:movieId');
    await screen.findByRole('heading', { name: 'CinemaHub Nguyễn Văn Cừ' });

    fireEvent.change(screen.getByLabelText('Cụm rạp'), {
      target: { value: '11111111-1111-4111-8111-111111111102' },
    });

    await waitFor(() => {
      expect(
        screen.getByText(/Không tìm thấy suất chiếu nào phù hợp với bộ lọc hiện tại/i)
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại bộ lọc' }));
    expect(await screen.findByRole('heading', { name: 'CinemaHub Nguyễn Văn Cừ' })).toBeInTheDocument();
  });

  it('filters showtimes using horizontal date chips on MovieDetailPage', async () => {
    renderWithRouter(<MovieDetailPage />, '/movies/mov-001', '/movies/:movieId');
    await screen.findByRole('heading', { name: 'CinemaHub Nguyễn Văn Cừ' });

    const dateGroup = screen.getByRole('group', { name: 'Ngày chiếu' });
    const chipButtons = dateGroup.querySelectorAll('button');
    expect(chipButtons.length).toBeGreaterThan(1);

    fireEvent.click(chipButtons[1]);
    expect(chipButtons[1]).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Tất cả ngày' }));
    expect(screen.getByRole('button', { name: 'Tất cả ngày' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('resolves movie.id when navigating by slug (e.g. from SSR share redirect)', async () => {
    renderWithRouter(<MovieDetailPage />, '/movies/dia-dao-mat-troi-trong-bong-toi', '/movies/:movieId');

    expect(
      await screen.findByRole('heading', { level: 1, name: /Địa Đạo: Mặt Trời Trong Bóng Tối/i })
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'CinemaHub Nguyễn Văn Cừ' })).toBeInTheDocument();
  });
});
