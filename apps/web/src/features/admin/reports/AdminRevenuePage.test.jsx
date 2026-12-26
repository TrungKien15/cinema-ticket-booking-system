import { cloneElement } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRevenuePage } from './AdminRevenuePage';

// jsdom has no layout, so give the chart a fixed size to draw into.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal()),
  ResponsiveContainer: ({ children }) => <div>{cloneElement(children, { width: 800, height: 400 })}</div>,
}));

const cinemaA = { id: '10000000-0000-4000-8000-000000000001', name: 'Cinema Quận 1', address: '1', city: 'HCM', isActive: true };
const cinemaB = { id: '10000000-0000-4000-8000-000000000002', name: 'Cinema Hà Nội', address: '2', city: 'HN', isActive: true };
const admin = { id: '20000000-0000-4000-8000-000000000001', role: 'admin', cinemaId: null, fullName: 'Admin' };
const manager = { ...admin, role: 'manager', cinemaId: cinemaA.id };
const uuid = (n) => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const movies = ['Mưa Đỏ', 'Avatar 3', 'Zootopia 2', 'Wicked', 'Tron: Ares', 'Conan', 'Lilo & Stitch', 'Mufasa', 'Dune', 'Elio']
  .map((movieTitle, index) => ({ movieId: uuid(index + 1), movieTitle, revenueVnd: (10 - index) * 1_000_000, ticketsSold: (10 - index) * 10, occupancyRate: (index + 1) / 20 }));

const report = {
  from: '2026-12-13', to: '2026-12-19', cinemaId: null,
  summary: { revenueVnd: 55_000_000, ticketRevenueVnd: 45_000_000, comboRevenueVnd: 10_000_000, ticketsSold: 550, bookingsCount: 230, occupancyRate: 0.4234 },
  byMovie: movies,
  byCinema: [
    { cinemaId: cinemaB.id, cinemaName: cinemaB.name, revenueVnd: 20_000_000, ticketsSold: 200, occupancyRate: 0.6 },
    { cinemaId: cinemaA.id, cinemaName: cinemaA.name, revenueVnd: 35_000_000, ticketsSold: 350, occupancyRate: 0.3 },
  ],
  byDate: [13, 14, 15, 16, 17, 18, 19].map((day) => ({
    date: `2026-12-${day}`, revenueVnd: day === 15 ? 0 : 1_000_000 * day, ticketsSold: day === 15 ? 0 : day, occupancyRate: day / 100,
  })),
  occupancyByRoom: [
    { roomId: uuid(21), roomName: 'Phòng 01', cinemaName: cinemaA.name, showtimesCount: 12, seatsSold: 300, seatCapacity: 1200, occupancyRate: 0.25 },
    { roomId: uuid(22), roomName: 'Phòng IMAX', cinemaName: cinemaA.name, showtimesCount: 8, seatsSold: 900, seatCapacity: 1000, occupancyRate: 0.9 },
  ],
};

const fetchMock = vi.fn();
const reply = (status, body) => new Response(JSON.stringify(body), { status });
const reportCalls = () => fetchMock.mock.calls.map(([url]) => new URL(url));

function openPage({ user = admin, cinemas = [cinemaA, cinemaB], path = '/admin/reports' } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[path]}><Routes>
      <Route path="/admin" element={<Outlet context={{ user, cinemas, accessToken: 'session-token' }} />}>
        <Route path="reports" element={<AdminRevenuePage />} />
      </Route>
    </Routes></MemoryRouter>
  </QueryClientProvider>);
}

function tableRows(name) {
  const region = screen.getByRole('region', { name });
  return within(region).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent.replace(/\s/g, ' ')));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-19T03:00:00Z'));
  fetchMock.mockReset().mockImplementation(async () => reply(200, { success: true, data: report }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('AdminRevenuePage', () => {
  it('loads the last 7 days for all cinemas with the session token', async () => {
    openPage();
    expect(await screen.findByText('55.000.000 ₫')).toBeInTheDocument();
    const [url] = reportCalls();
    expect(url.pathname).toMatch(/\/admin\/reports\/revenue$/);
    expect(Object.fromEntries(url.searchParams)).toEqual({ from: '2026-12-13', to: '2026-12-19' });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store', headers: expect.objectContaining({ Authorization: 'Bearer session-token' }) });
  });

  it('shows the headline figures', async () => {
    openPage();
    expect(await screen.findByText('Vé 45.000.000 ₫ · Combo 10.000.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('550')).toBeInTheDocument();
    expect(screen.getByText('230')).toBeInTheDocument();
    expect(screen.getByText('42,3%')).toBeInTheDocument();
  });

  it('ranks movies by revenue and folds the tail into "Khác"', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    const rows = tableRows('Doanh thu theo phim');
    expect(rows).toHaveLength(8);
    expect(rows[0]).toEqual(['Mưa Đỏ', '10.000.000 ₫', '100', '5%']);
    expect(rows[7]).toEqual(['Khác (3)', '6.000.000 ₫', '60', '—']);
  });

  it('ranks cinemas and rooms from highest to lowest', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    expect(tableRows('Doanh thu theo rạp').map((row) => row[0])).toEqual(['Cinema Quận 1', 'Cinema Hà Nội']);
    expect(tableRows('Tỷ lệ lấp đầy phòng chiếu')[0]).toEqual(['Phòng IMAX · Cinema Quận 1', '90%', '900 / 1.000', '8']);
  });

  it('draws one bar per row in the chart', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    const region = screen.getByRole('region', { name: 'Doanh thu theo phim' });
    await waitFor(() => expect(region.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(8));
  });

  it('filters by cinema and hides the one-bar cinema chart', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    fireEvent.change(screen.getByLabelText('Rạp'), { target: { value: cinemaB.id } });

    await waitFor(() => expect(reportCalls().at(-1).searchParams.get('cinemaId')).toBe(cinemaB.id));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Doanh thu theo rạp' })).not.toBeInTheDocument());
  });

  it('keeps a manager to the assigned cinema', async () => {
    openPage({ user: manager, cinemas: [cinemaA] });
    await screen.findByText('55.000.000 ₫');
    expect(reportCalls()[0].searchParams.get('cinemaId')).toBe(cinemaA.id);
    expect(screen.queryByLabelText('Rạp')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Doanh thu theo rạp' })).not.toBeInTheDocument();
  });

  it('switches to this month', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    fireEvent.change(screen.getByLabelText('Khoảng thời gian'), { target: { value: 'month' } });
    await waitFor(() => expect(Object.fromEntries(reportCalls().at(-1).searchParams)).toEqual({ from: '2026-12-01', to: '2026-12-19' }));
  });

  it('does not request a custom range that ends before it starts', async () => {
    openPage({ path: '/admin/reports?period=custom&from=2026-12-10&to=2026-12-01' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Ngày bắt đầu phải trước ngày kết thúc.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requests a valid custom range', async () => {
    openPage({ path: '/admin/reports?period=custom&from=2026-12-01&to=2026-12-10' });
    await screen.findByText('55.000.000 ₫');
    expect(Object.fromEntries(reportCalls()[0].searchParams)).toEqual({ from: '2026-12-01', to: '2026-12-10' });
  });

  it('shows every day of the period in date order, days without sales included', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    const rows = tableRows('Doanh thu theo ngày');
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual(['13/12/2026', '13.000.000 ₫', '13', '13%']);
    expect(rows[2]).toEqual(['15/12/2026', '0 ₫', '0', '15%']);
    const region = screen.getByRole('region', { name: 'Doanh thu theo ngày' });
    await waitFor(() => expect(region.querySelectorAll('.recharts-line-dot')).toHaveLength(7));
  });

  it('switches every breakdown to tickets sold without another request', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    fireEvent.change(screen.getByLabelText('Chỉ số'), { target: { value: 'tickets' } });
    for (const by of ['ngày', 'phim', 'rạp']) {
      expect(await screen.findByRole('region', { name: `Vé bán theo ${by}` })).toBeInTheDocument();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ranks by occupancy without folding rates into "Khác"', async () => {
    openPage({ path: '/admin/reports?metric=occupancy' });
    await screen.findByText('55.000.000 ₫');
    const rows = tableRows('Tỷ lệ lấp đầy theo phim');
    expect(rows).toHaveLength(10);
    expect(rows[0]).toEqual(['Elio', '1.000.000 ₫', '10', '50%']);
    expect(tableRows('Tỷ lệ lấp đầy theo rạp')[0][0]).toBe('Cinema Hà Nội');
  });

  it('explains when the cinema is out of scope, and retries', async () => {
    fetchMock.mockResolvedValue(reply(404, { success: false, error: { code: 'NOT_FOUND', message: 'x' } }));
    openPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy rạp này trong phạm vi quản lý.');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('shows the data table instead of the chart on request', async () => {
    openPage();
    await screen.findByText('55.000.000 ₫');
    const region = screen.getByRole('region', { name: 'Doanh thu theo phim' });
    fireEvent.click(within(region).getByRole('button', { name: 'Xem dạng bảng' }));
    expect(region.querySelector('.recharts-wrapper')).toBeNull();
    expect(within(region).getByRole('button', { name: 'Xem biểu đồ' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says so when a period has no sales', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: { ...report, byMovie: [], byCinema: [], occupancyByRoom: [], byDate: report.byDate.map((day) => ({ ...day, revenueVnd: 0 })) } }));
    openPage();
    expect(await screen.findAllByText('Không có dữ liệu trong khoảng thời gian này.')).toHaveLength(3);
  });
});
