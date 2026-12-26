import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminBookingsPage } from './AdminBookingsPage';

const id = '10000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';
const cinema = { id, name: 'Cinema HCM' };
const otherCinema = { id: otherId, name: 'Cinema Hà Nội' };
const booking = {
  id, movieId: id, bookingCode: 'CINAAA111', movieTitle: 'Mai', posterUrl: null, cinemaName: cinema.name,
  cinemaAddress: '123 Nguyễn Huệ', roomName: 'Phòng 01', startsAt: '2026-12-20T12:30:00.000Z', format: '2D',
  status: 'confirmed', seats: ['A1', 'A2'], totalAmountVnd: 190_000, paidAt: '2026-12-18T03:00:00.000Z',
  createdAt: '2026-12-18T02:55:00.000Z', showtimeCancelled: false,
  customerName: 'Trần Khách Hàng', customerEmail: 'khach@example.test', customerPhone: '0912345678',
};
const pending = { ...booking, id: otherId, bookingCode: 'CINBBB222', status: 'pending', paidAt: null };
const api = vi.fn();
const reply = (items, meta) => new Response(JSON.stringify({
  success: true, data: items, meta: { page: 1, pageSize: 20, total: items.length, totalPages: 1, ...meta },
}));
const lastQuery = () => Object.fromEntries(new URL(api.mock.calls.at(-1)[0]).searchParams);

beforeEach(() => {
  api.mockReset().mockImplementation(async () => reply([booking, pending]));
  vi.stubGlobal('fetch', api);
});
afterEach(() => vi.unstubAllGlobals());

function openPage(role = 'admin', path = '/admin/bookings') {
  const user = { role, cinemaId: role === 'manager' ? id : null };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}><Routes>
        <Route element={<Outlet context={{ user, cinemas: role === 'manager' ? [cinema] : [cinema, otherCinema], accessToken: 'test-session' }} />}>
          <Route path="/admin/bookings" element={<AdminBookingsPage />} />
        </Route>
      </Routes></MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Admin bookings page', () => {
  it('lists bookings with the customer, showtime, seats and payment', async () => {
    openPage();
    const row = within((await screen.findByText('CINAAA111')).closest('tr'));
    for (const text of ['Trần Khách Hàng', 'khach@example.test', '0912345678', 'Mai', '19:30 20/12/2026 · 2D', 'Ghế A1, A2', 'Đã xác nhận']) {
      expect(row.getByText(text)).toBeInTheDocument();
    }
    expect(row.getByText(/190\.000/)).toBeInTheDocument();
    expect(within(screen.getByText('CINBBB222').closest('tr')).getByText('Chưa thanh toán')).toBeInTheDocument();
    expect(lastQuery()).toEqual({ page: '1', pageSize: '20', status: 'all' });
    expect(api.mock.calls[0][1].headers.Authorization).toBe('Bearer test-session');
  });

  it('sends every filter and goes back to the first page', async () => {
    openPage('admin', '/admin/bookings?page=3');
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'cancelled' } });
    fireEvent.change(screen.getByLabelText('Rạp'), { target: { value: otherId } });
    fireEvent.change(screen.getByLabelText('Đặt từ ngày'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: ' khach@example.test ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    await screen.findByText('CINAAA111');
    expect(lastQuery()).toEqual({
      page: '1', pageSize: '20', status: 'cancelled', cinemaId: otherId, from: '2026-12-01', to: '2026-12-20', q: 'khach@example.test',
    });
  });

  it('keeps a manager to the assigned cinema, whatever the URL says', async () => {
    openPage('manager', `/admin/bookings?cinemaId=${otherId}`);
    await screen.findByText('CINAAA111');
    expect(lastQuery().cinemaId).toBe(id);
    expect(screen.queryByLabelText('Rạp')).not.toBeInTheDocument();
  });

  it('ignores filters that make no sense', async () => {
    openPage('admin', '/admin/bookings?page=-2&status=lost&cinemaId=1&from=hom-qua');
    await screen.findByText('CINAAA111');
    expect(lastQuery()).toEqual({ page: '1', pageSize: '20', status: 'all' });
  });

  it('does not search a reversed date range', () => {
    openPage('admin', '/admin/bookings?from=2026-12-20&to=2026-12-01');
    expect(screen.getByRole('alert')).toHaveTextContent('Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.');
    expect(api).not.toHaveBeenCalled();
  });

  it('shows one showtime when opened from the schedule and can drop that filter', async () => {
    openPage('admin', `/admin/bookings?showtimeId=${id}`);
    await screen.findByText('CINAAA111');
    expect(lastQuery().showtimeId).toBe(id);
    fireEvent.click(screen.getByRole('button', { name: 'Xem mọi suất chiếu' }));
    await screen.findByText('CINAAA111');
    expect(lastQuery()).not.toHaveProperty('showtimeId');
  });

  it('moves between pages and returns to the last one when the URL is past the end', async () => {
    api.mockImplementation(async (url) => reply([booking], { page: Number(new URL(url).searchParams.get('page')), total: 21, totalPages: 2 }));
    openPage('admin', '/admin/bookings?page=9');
    expect(await screen.findByText('21 kết quả · Trang 2/2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(await screen.findByText('21 kết quả · Trang 1/2')).toBeInTheDocument();
  });

  it('offers a retry when the bookings cannot be loaded', async () => {
    api.mockImplementationOnce(async () => new Response('{}', { status: 500 }));
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('CINAAA111')).toBeInTheDocument();
  });
});
