import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomSeatsPage } from './RoomSeatsPage';

const cinema = { id: '10000000-0000-4000-8000-000000000001', name: 'Cinema Quận 1', city: 'Hồ Chí Minh', address: '1 Lê Lợi', isActive: true };
const roomId = '30000000-0000-4000-8000-000000000001';
const room = { id: roomId, cinemaId: cinema.id, name: 'Phòng 1', format: '2D', totalRows: 2, totalCols: 3, isActive: true };
const seat = (rowLabel, seatNumber, seatType = 'standard', isActive = true) => ({
  id: `40000000-0000-4000-8000-0000000000${rowLabel === 'A' ? 1 : 2}${seatNumber}`,
  roomId, rowLabel, seatNumber, seatCode: `${rowLabel}${seatNumber}`, seatType, isActive,
});
const layout = [seat('A', 1), seat('A', 2), seat('A', 3), seat('B', 1, 'vip'), seat('B', 2, 'vip'), seat('B', 3, 'vip')];
const fetchMock = vi.fn();

function reply(status, data) {
  return new Response(JSON.stringify({ success: status === 200, data }), { status });
}

function openPage({ role = 'admin', cinemas = [cinema] } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/admin/rooms/${roomId}/seats`]}><Routes>
        <Route element={<Outlet context={{ user: { role }, cinemas, accessToken: 'session-token' }} />}>
          <Route path="/admin/rooms/:roomId/seats" element={<RoomSeatsPage />} />
        </Route>
      </Routes></MemoryRouter>
    </QueryClientProvider>
  );
}

function seatButton(code, type) {
  return screen.getByRole('button', { name: `Ghế ${code}, ${type}` });
}

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async (_url, options) => {
    if (options.method !== 'PUT') return reply(200, { room, seats: layout });
    const updates = JSON.parse(options.body).seats;
    const seats = layout.map((item) => ({ ...item, ...updates.find((update) => update.seatCode === item.seatCode) }));
    return reply(200, { room, seats });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('Room seat map editor', () => {
  it('renders the stored layout by row with seat counts', async () => {
    openPage();
    expect(await screen.findByRole('heading', { name: 'Sơ đồ ghế · Phòng 1' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(seatButton('A1', 'Thường')).toHaveAttribute('data-seat-type', 'standard');
    expect(seatButton('B3', 'VIP')).toHaveAttribute('data-seat-type', 'vip');
    expect(screen.getByRole('list', { name: 'Thống kê ghế' })).toHaveTextContent('Thường: 3VIP: 3Ghế đôi: 0Ngừng sử dụng: 0');
    expect(screen.getByRole('button', { name: 'Lưu sơ đồ ghế' })).toBeDisabled();
  });

  it('paints seats and a whole row, then saves only the changed seats', async () => {
    openPage();
    await screen.findByRole('heading', { name: 'Sơ đồ ghế · Phòng 1' });

    fireEvent.click(screen.getByRole('radio', { name: 'Ghế đôi' }));
    fireEvent.click(seatButton('A1', 'Thường'));
    fireEvent.click(screen.getByRole('radio', { name: 'Ngừng sử dụng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng cho cả hàng B' }));
    // Repainting a seat with its stored value is not a change.
    fireEvent.click(screen.getByRole('radio', { name: 'Thường' }));
    fireEvent.click(seatButton('A2', 'Thường'));

    expect(seatButton('A1', 'Ghế đôi')).toBeInTheDocument();
    expect(seatButton('B2', 'ngừng sử dụng')).toHaveAttribute('data-active', 'false');
    expect(screen.getByText('4 ghế chưa lưu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu sơ đồ ghế' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Đã lưu 4 ghế.');
    const [url, request] = fetchMock.mock.calls.find(([, options]) => options.method === 'PUT');
    expect(url).toMatch(`/rooms/${roomId}/seats`);
    expect(request.headers).toMatchObject({ Authorization: 'Bearer session-token' });
    expect(JSON.parse(request.body).seats).toEqual([
      { seatCode: 'A1', seatType: 'couple', isActive: true },
      { seatCode: 'B1', seatType: 'vip', isActive: false },
      { seatCode: 'B2', seatType: 'vip', isActive: false },
      { seatCode: 'B3', seatType: 'vip', isActive: false },
    ]);
    expect(screen.getByRole('button', { name: 'Lưu sơ đồ ghế' })).toBeDisabled();
  });

  it('discards unsaved edits on undo', async () => {
    openPage();
    await screen.findByRole('heading', { name: 'Sơ đồ ghế · Phòng 1' });
    fireEvent.click(seatButton('A3', 'Thường'));
    expect(seatButton('A3', 'VIP')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(seatButton('A3', 'Thường')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, options]) => options.method === 'PUT')).toBe(false);
  });

  it('keeps the edits and reports an error when saving fails', async () => {
    openPage();
    await screen.findByRole('heading', { name: 'Sơ đồ ghế · Phòng 1' });
    fetchMock.mockImplementation(async () => reply(500, null));
    fireEvent.click(seatButton('A1', 'Thường'));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu sơ đồ ghế' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thể lưu sơ đồ ghế');
    expect(seatButton('A1', 'VIP')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu sơ đồ ghế' })).toBeEnabled();
  });

  it('shows the layout read-only to managers', async () => {
    openPage({ role: 'manager' });
    await screen.findByRole('heading', { name: 'Sơ đồ ghế · Phòng 1' });
    expect(screen.getByText(/chế độ chỉ đọc/)).toBeInTheDocument();
    expect(seatButton('A1', 'Thường')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Lưu sơ đồ ghế' })).not.toBeInTheDocument();
  });

  it('hides rooms outside the cinemas in scope', async () => {
    openPage({ role: 'manager', cinemas: [{ ...cinema, id: '10000000-0000-4000-8000-000000000002' }] });
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy phòng chiếu' })).toBeInTheDocument();
  });
});
