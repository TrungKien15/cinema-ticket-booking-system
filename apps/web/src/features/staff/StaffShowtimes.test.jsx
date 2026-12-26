import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/features/auth/AuthContext';
import { getDateKeyVN } from '@/lib/utils';
import { AttendeesPage } from './AttendeesPage';
import { StaffLayout } from './StaffLayout';
import { StaffShowtimesPage } from './StaffShowtimesPage';

const cinema = { id: '10000000-0000-4000-8000-000000000001', name: 'Cinema Quận 1' };
const otherCinema = { id: '10000000-0000-4000-8000-000000000002', name: 'Cinema Hà Nội' };
const staff = {
  id: '20000000-0000-4000-8000-000000000003', role: 'staff', fullName: 'Trần Nhân Viên', email: 'staff@example.test',
  phoneNumber: null, cinemaId: cinema.id, status: 'active', emailVerifiedAt: null,
};
const showtime = {
  id: '30000000-0000-4000-8000-000000000001', movieTitle: 'Mưa Đỏ', roomName: 'Phòng 01',
  startsAt: '2026-12-20T12:30:00.000Z', format: '2D', status: 'started',
};
const listed = { ...showtime, cinemaName: cinema.name, totalSeats: 50, availableSeats: 47 };
const attendees = {
  showtime,
  summary: { ticketsSold: 3, checkedIn: 2 },
  attendees: [
    { bookingCode: 'CINAAA111', customerName: 'Trần Khách', seats: ['A1', 'A2'], status: 'checked_in', checkedInAt: '2026-12-20T12:10:00.000Z' },
    { bookingCode: 'CINBBB222', customerName: 'Lê Vãng Lai', seats: ['B5'], status: 'confirmed', checkedInAt: null },
  ],
};
const api = vi.fn();
let user;
let attendeesReply;
const reply = (status, data, meta) => new Response(JSON.stringify({ success: status === 200, data, meta }), { status });
const showtimeQuery = () => {
  const url = api.mock.calls.map(([value]) => new URL(value)).findLast(({ pathname }) => pathname.endsWith('/staff/showtimes'));
  return Object.fromEntries(url.searchParams);
};

beforeEach(() => {
  user = staff;
  attendeesReply = () => reply(200, attendees);
  api.mockReset().mockImplementation(async (value) => {
    const { pathname } = new URL(value);
    if (pathname.endsWith('/auth/me')) return reply(200, { user });
    if (pathname.endsWith('/cinemas')) return reply(200, [cinema, otherCinema]);
    if (pathname.endsWith(`/cinemas/${cinema.id}`)) return reply(200, cinema);
    if (pathname.endsWith('/attendees')) return attendeesReply();
    return reply(200, [listed], { page: 1, pageSize: 20, total: 1, totalPages: 1 });
  });
  vi.stubGlobal('fetch', api);
});
afterEach(() => vi.unstubAllGlobals());

function openPage(path = '/staff/showtimes', auth = {}) {
  const tree = (token) => (
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ status: 'authenticated', accessToken: token, userId: staff.id, ...auth }}>
        <MemoryRouter initialEntries={[path]}><Routes>
          <Route path="/staff" element={<StaffLayout />}>
            <Route path="showtimes" element={<StaffShowtimesPage />} />
            <Route path="showtimes/:showtimeId" element={<AttendeesPage />} />
          </Route>
          <Route path="/" element={<h1>Trang chủ</h1>} />
        </Routes></MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  const client = new QueryClient();
  const { rerender } = render(tree('session-token'));
  return { rotateToken: () => rerender(tree('rotated-token')) };
}

describe('Staff showtimes', () => {
  it('lists today’s showtimes and opens the attendees of one', async () => {
    openPage();
    const row = within((await screen.findByText('Mưa Đỏ')).closest('tr'));
    for (const text of ['19:30', 'Phòng 01 · 2D', '47/50', 'Đang chiếu']) expect(row.getByText(text)).toBeInTheDocument();
    expect(showtimeQuery()).toEqual({ page: '1', pageSize: '20', date: getDateKeyVN(new Date()) });
    expect(screen.queryByLabelText('Rạp')).not.toBeInTheDocument();

    fireEvent.click(row.getByRole('link', { name: 'Xem khán giả Mưa Đỏ 19:30 Phòng 01' }));
    expect(await screen.findByRole('heading', { name: 'Mưa Đỏ' })).toBeInTheDocument();
  });

  it('picks another day', async () => {
    openPage();
    fireEvent.change(await screen.findByLabelText('Ngày chiếu'), { target: { value: '2026-12-20' } });
    await waitFor(() => expect(showtimeQuery().date).toBe('2026-12-20'));
  });

  it('lets an admin pick a cinema, and ignores a cinema in the URL of staff', async () => {
    user = { ...staff, role: 'admin', cinemaId: null };
    openPage();
    await screen.findByRole('option', { name: 'Cinema Hà Nội' });
    fireEvent.change(screen.getByLabelText('Rạp'), { target: { value: otherCinema.id } });
    await waitFor(() => expect(showtimeQuery().cinemaId).toBe(otherCinema.id));
  });

  it('does not send a cinema for staff, whatever the URL says', async () => {
    openPage(`/staff/showtimes?cinemaId=${otherCinema.id}`);
    await screen.findByText('Mưa Đỏ');
    expect(showtimeQuery()).not.toHaveProperty('cinemaId');
  });
});

describe('Staff session', () => {
  it('keeps what was typed when the access token is replaced', async () => {
    const { rotateToken } = openPage(`/staff/showtimes/${showtime.id}`);
    fireEvent.change(await screen.findByLabelText('Tìm kiếm'), { target: { value: 'vãng' } });
    rotateToken();
    expect(screen.getByLabelText('Tìm kiếm')).toHaveValue('vãng');

    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    await waitFor(() => expect(api.mock.lastCall[1].headers.Authorization).toBe('Bearer rotated-token'));
  });

  it('signs out from the staff pages', async () => {
    const signOut = vi.fn();
    openPage('/staff/showtimes', { signOut });
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }));
    expect(signOut).toHaveBeenCalledOnce();
    expect(screen.getByRole('heading', { name: 'Trang chủ' })).toBeInTheDocument();
  });
});

describe('Showtime attendees', () => {
  const path = `/staff/showtimes/${showtime.id}`;

  it('shows seat counts and who has been checked in', async () => {
    openPage(path);
    expect(await screen.findByText('19:30 20/12/2026 · Phòng 01 · 2D · Đang chiếu')).toBeInTheDocument();
    const counts = [...screen.getByLabelText('Tổng hợp vé').querySelectorAll('dd')].map((item) => item.textContent);
    expect(counts).toEqual(['3', '2', '1']);
    const row = within(screen.getByText('CINAAA111').closest('tr'));
    for (const text of ['Trần Khách', 'A1, A2', 'Đã soát', 'lúc 19:10']) expect(row.getByText(text)).toBeInTheDocument();
  });

  it('finds guests by name, code or seat, and by status', async () => {
    openPage(path);
    const search = await screen.findByLabelText('Tìm kiếm');
    for (const [text, code] of [['vãng', 'CINBBB222'], ['aaa1', 'CINAAA111'], ['b5', 'CINBBB222']]) {
      fireEvent.change(search, { target: { value: text } });
      expect(screen.getAllByText(/^CIN/).map((item) => item.textContent)).toEqual([code]);
    }
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'checked_in' } });
    expect(screen.getByText('Không có khán giả phù hợp.')).toBeInTheDocument();
  });

  it('keeps the list on screen when a reload fails', async () => {
    openPage(path);
    await screen.findByText('CINAAA111');
    attendeesReply = () => reply(500);
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thể cập nhật.');
    expect(screen.getByText('CINAAA111')).toBeInTheDocument();
  });

  it('explains a showtime of another cinema', async () => {
    attendeesReply = () => reply(404);
    openPage(path);
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy suất chiếu' })).toBeInTheDocument();
  });
});
