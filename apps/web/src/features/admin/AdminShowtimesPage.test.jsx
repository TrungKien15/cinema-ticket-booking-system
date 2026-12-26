import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminShowtimesPage } from './AdminShowtimesPage';

const id = '10000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';
const cinema = { id, name: 'Cinema HCM', isActive: true };
const otherCinema = { id: otherId, name: 'Cinema Hà Nội', isActive: true };
const movie = { id, title: 'Mai', durationMinutes: 120, releaseDate: '2026-12-01', ageRating: 'P', status: 'now_showing' };
const room = { id, cinemaId: id, name: 'Phòng 01', format: '2D', totalRows: 6, totalCols: 8, isActive: true };
const showtime = {
  id, cinemaId: id, cinemaName: cinema.name, movieId: id, movieTitle: movie.title, roomId: id, roomName: room.name,
  format: '2D', startsAt: '2026-12-20T12:30:00Z', endsAt: '2026-12-20T14:30:00Z', basePriceVnd: 95000, status: 'on_sale',
};
const meta = { page: 1, pageSize: 20, total: 1, totalPages: 1 };
const fetchMock = vi.fn();
const showModal = HTMLDialogElement.prototype.showModal;
let rows;
let mutationError;

beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; });
afterAll(() => { HTMLDialogElement.prototype.showModal = showModal; });
beforeEach(() => {
  vi.setSystemTime('2026-12-15T03:00:00Z');
  rows = [showtime]; mutationError = null;
  fetchMock.mockReset().mockImplementation(async (url, options) => {
    const parsed = new URL(url);
    let data = rows;
    if (parsed.pathname.endsWith('/movies')) data = [movie];
    if (parsed.pathname.endsWith('/showtimes/rooms')) {
      const cinemaId = parsed.searchParams.get('cinemaId');
      data = [{ ...room, id: cinemaId, cinemaId }];
    }
    if (options.method) {
      if (mutationError) return new Response(JSON.stringify({ success: false, error: mutationError }), { status: 409 });
      const values = JSON.parse(options.body);
      data = { ...showtime, ...values };
      rows = [data];
    }
    return new Response(JSON.stringify({ success: true, data, meta }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function openPage(role = 'admin', path = '/admin/showtimes') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <MemoryRouter initialEntries={[path]}><Routes>
        <Route element={<Outlet context={{ user: { role, cinemaId: id }, cinemas: role === 'manager' ? [cinema] : [cinema, otherCinema], accessToken: 'test-session' }} />}>
          <Route path="/admin/showtimes" element={<AdminShowtimesPage />} />
        </Route>
      </Routes></MemoryRouter>
    </QueryClientProvider>
  );
}

async function openForm() {
  await screen.findByRole('cell', { name: 'Mai' });
  fireEvent.click(screen.getByRole('button', { name: 'Tạo suất chiếu' }));
  await screen.findByRole('option', { name: 'Mai · 120 phút' });
  await waitFor(() => expect(screen.getByLabelText('Phòng chiếu')).not.toBeDisabled());
  return screen.getByRole('dialog');
}

async function fillForm() {
  fireEvent.change(screen.getByLabelText('Phim'), { target: { value: id } });
  fireEvent.change(screen.getByLabelText('Phòng chiếu'), { target: { value: id } });
  fireEvent.change(screen.getByLabelText('Giờ bắt đầu (Việt Nam)'), { target: { value: '2026-12-20T19:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Tạo và mở bán' }));
}

describe('Showtime scheduling screen', () => {
  it('loads all statuses and links to the real booking route', async () => {
    openPage();
    expect(await screen.findByRole('cell', { name: 'Mai' })).toBeInTheDocument();
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('status')).toBe('all');
    expect(screen.getByRole('link', { name: 'Xem đặt vé' })).toHaveAttribute('href', `/booking/${id}`);
    expect(screen.getByRole('link', { name: 'Đơn đặt Mai' })).toHaveAttribute('href', `/admin/bookings?showtimeId=${id}`);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer test-session');
  });

  it('limits manager queries and cinema choices to their assigned cinema', async () => {
    openPage('manager');
    const dialog = await openForm();
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('cinemaId')).toBe(id);
    expect(screen.queryByLabelText('Rạp')).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Rạp chiếu').options).toHaveLength(1);
    expect(within(dialog).queryByRole('option', { name: otherCinema.name })).not.toBeInTheDocument();
  });

  it('validates required selections and time before making a create request', async () => {
    openPage(); await openForm();
    fireEvent.click(screen.getByRole('button', { name: 'Tạo và mở bán' }));
    await waitFor(() => expect(screen.getByLabelText('Giờ bắt đầu (Việt Nam)')).toHaveAttribute('aria-invalid', 'true'));
    expect(fetchMock.mock.calls.some(([, options]) => options.method === 'POST')).toBe(false);
  });

  it('creates and opens sales with Vietnam time converted to UTC', async () => {
    openPage(); await openForm(); await fillForm();
    expect(await screen.findByText('Đã tạo và mở bán suất chiếu Mai.')).toBeInTheDocument();
    const [url, options] = fetchMock.mock.calls.find(([, options]) => options.method === 'POST');
    expect(url).toMatch(/\/admin\/showtimes$/);
    expect(JSON.parse(options.body)).toEqual({ cinemaId: id, movieId: id, roomId: id, startsAt: '2026-12-20T12:30:00.000Z', basePriceVnd: 95000 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Ngày chiếu')).toHaveValue('2026-12-20'));
  });

  it('refuses a start time that has passed', async () => {
    vi.setSystemTime('2026-12-20T12:30:00Z');
    openPage(); await openForm(); await fillForm();
    expect(await screen.findByText('Giờ bắt đầu phải ở tương lai.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, options]) => options.method === 'POST')).toBe(false);
  });

  it('clears a selected room when changing cinema', async () => {
    openPage(); await openForm();
    fireEvent.change(screen.getByLabelText('Phòng chiếu'), { target: { value: id } });
    fireEvent.change(screen.getByLabelText('Rạp chiếu'), { target: { value: otherId } });
    await waitFor(() => expect(screen.getByLabelText('Phòng chiếu')).not.toBeDisabled());
    expect(screen.getByLabelText('Phòng chiếu')).toHaveValue('');
    expect(fetchMock.mock.calls.some(([url]) => url.includes(`/showtimes/rooms?cinemaId=${otherId}`))).toBe(true);
  });

  it('searches movies on the server to reach titles beyond the first page', async () => {
    openPage(); await openForm();
    fireEvent.change(screen.getByLabelText('Tìm phim'), { target: { value: 'Dune' } });
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => new URL(url).searchParams.get('q') === 'Dune')).toBe(true));
    expect(screen.getByLabelText('Phim')).toHaveValue('');
  });

  it('displays an overlapping schedule error and preserves entered values', async () => {
    mutationError = { code: 'SHOWTIME_OVERLAP', message: 'Phòng chiếu đã có suất chiếu trùng khung giờ này' };
    openPage(); await openForm(); await fillForm();
    expect(await screen.findByRole('alert')).toHaveTextContent(mutationError.message);
    expect(screen.getByLabelText('Giờ bắt đầu (Việt Nam)')).toHaveValue('2026-12-20T19:30');
    expect(screen.getByRole('button', { name: 'Tạo và mở bán' })).not.toBeDisabled();
  });

  it('requires confirmation before starting and then allows completion', async () => {
    vi.setSystemTime('2026-12-20T12:00:00Z');
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu chiếu Mai' }));
    expect(fetchMock.mock.calls.some(([, options]) => options.method === 'PATCH')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã cập nhật suất chiếu. Đang chiếu.')).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls.find(([, options]) => options.method === 'PATCH')[1].body)).toEqual({ status: 'started' });
    fireEvent.click(await screen.findByRole('button', { name: 'Hoàn tất Mai' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã cập nhật suất chiếu. Đã hoàn tất.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bắt đầu chiếu Mai' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Xem đặt vé' })).not.toBeInTheDocument();
  });

  it.each(['on_sale', 'started'])('cancels a showtime that is %s after confirmation', async (status) => {
    rows = [{ ...showtime, status }];
    openPage('manager');
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy suất Mai' }));
    expect(within(screen.getByRole('dialog', { name: 'Hủy suất chiếu' })).getByText(/không thể hoàn tác/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, options]) => options.method === 'PATCH')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã cập nhật suất chiếu. Đã hủy.')).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls.find(([, options]) => options.method === 'PATCH')[1].body)).toEqual({ status: 'cancelled' });
    expect(screen.queryByRole('button', { name: 'Hủy suất Mai' })).not.toBeInTheDocument();
  });

  it('starts a showtime from 60 minutes before its time, with a warning until then', async () => {
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu chiếu Mai' }));
    expect(screen.getByText(/^Chưa thể bắt đầu\. .*18:30/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));

    vi.setSystemTime('2026-12-20T11:30:00Z');
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu chiếu Mai' }));
    expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeEnabled();
    expect(screen.getByText(/^Chưa tới giờ chiếu/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    vi.setSystemTime('2026-12-20T12:31:00Z');
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu chiếu Mai' }));
    expect(screen.queryByText(/^Chưa tới giờ chiếu/)).not.toBeInTheDocument();
  });

  it('sends date and status filters and resets the page', async () => {
    openPage('admin', '/admin/showtimes?page=2');
    await screen.findByRole('cell', { name: 'Mai' });
    fireEvent.change(screen.getByLabelText('Ngày chiếu'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'started' } });
    await waitFor(() => {
      const params = new URL(fetchMock.mock.lastCall[0]).searchParams;
      expect(params.get('date')).toBe('2026-12-20');
      expect(params.get('status')).toBe('started');
      expect(params.get('page')).toBe('1');
    });
  });

  it('allows retrying after a failed list request', async () => {
    fetchMock.mockRejectedValueOnce(new Error('Offline'));
    openPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thể tải dữ liệu.');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('cell', { name: 'Mai' })).toBeInTheDocument();
  });
});
