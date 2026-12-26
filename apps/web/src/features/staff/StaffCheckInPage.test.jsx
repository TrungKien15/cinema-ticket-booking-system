import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/features/auth/AuthContext';
import { StaffCheckInPage } from './StaffCheckInPage';
import { StaffLayout } from './StaffLayout';

// The camera cannot run in jsdom: a stand-in scanner lets a test "show" a QR to it.
vi.mock('./QrScanner', () => ({
  QrScanner: ({ onDetected, paused }) => (
    <div>
      <input aria-label="QR giả lập" onChange={(event) => onDetected(event.target.value)} />
      {paused && <p>Đang kiểm tra vé…</p>}
    </div>
  ),
}));

const cinemaId = '10000000-0000-4000-8000-000000000001';
const user = {
  id: '20000000-0000-4000-8000-000000000003', role: 'staff', fullName: 'Trần Nhân Viên Soát Vé', email: 'staff@example.test',
  phoneNumber: null, cinemaId, status: 'active', emailVerifiedAt: null,
};
const ticket = {
  bookingCode: 'K47A-QAXP-820', customerName: 'Lê Khách', movieTitle: 'Mưa Đỏ', cinemaName: 'Cinema Quận 1',
  roomName: 'Phòng 01', startsAt: '2026-12-16T12:30:00.000Z', format: '2D', seats: ['A1', 'A2'],
  status: 'checked_in', checkedInAt: '2026-12-16T12:10:00.000Z',
};
const qr = JSON.stringify({ version: 1, bookingCode: ticket.bookingCode, verificationToken: 'signed-token' });
const fetchMock = vi.fn();

function reply(status, data, error) {
  return new Response(JSON.stringify(status === 200 ? { success: true, data } : { success: false, error }), { status });
}

function meReply(overrides = {}) {
  return reply(200, { user: { ...user, ...overrides } });
}

// Answers the dev-branch endpoints the page reads before any check-in.
function api(checkInReply, meOverrides) {
  return async (url) => {
    const path = String(url);
    if (path.endsWith('/auth/me')) return meReply(meOverrides);
    if (path.endsWith(`/cinemas/${cinemaId}`)) return reply(200, { id: cinemaId, name: 'Cinema Quận 1' });
    return checkInReply();
  };
}

function openPage(auth = { status: 'authenticated', accessToken: 'session-token' }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}><AuthContext.Provider value={auth}>
    <MemoryRouter initialEntries={['/staff/check-in']}><Routes>
      <Route path="/login" element={<h1>Đăng nhập</h1>} />
      <Route path="/staff" element={<StaffLayout />}><Route path="check-in" element={<StaffCheckInPage />} /></Route>
    </Routes></MemoryRouter>
  </AuthContext.Provider></QueryClientProvider>);
}

function scan(text) {
  fireEvent.change(screen.getByLabelText('QR giả lập'), { target: { value: text } });
}

function checkInCalls() {
  return fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/staff/check-in'));
}

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(api(() => reply(200, ticket)));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('StaffCheckInPage', () => {
  it('redirects guests to login without contacting the API', async () => {
    openPage({ status: 'anonymous', accessToken: null });
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the staff member and assigned cinema', async () => {
    openPage();
    expect(await screen.findByText('Trần Nhân Viên Soát Vé · Cinema Quận 1')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching('/auth/me$'), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer session-token' }), cache: 'no-store',
    }));
    expect(screen.getByRole('link', { name: 'Về trang đặt vé' })).toHaveAttribute('href', '/');
  });

  it.each([
    ['a customer', { role: 'customer', cinemaId: null }],
    ['a locked staff account', { status: 'locked' }],
    ['staff without a cinema', { cinemaId: null }],
  ])('keeps %s off the page', async (_label, overrides) => {
    fetchMock.mockImplementation(api(() => reply(200, ticket), overrides));
    openPage();
    expect(await screen.findByRole('heading', { name: 'Không có quyền truy cập' })).toBeInTheDocument();
    expect(screen.queryByLabelText('QR giả lập')).not.toBeInTheDocument();
  });

  it('sends an expired session back to login', async () => {
    fetchMock.mockResolvedValue(reply(401, null, { code: 'UNAUTHORIZED', message: 'x' }));
    openPage();
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('offers a retry when the profile cannot load', async () => {
    fetchMock.mockResolvedValue(reply(500, null, { code: 'INTERNAL_SERVER_ERROR', message: 'x' }));
    openPage();
    expect(await screen.findByRole('heading', { name: 'Chưa thể tải trang nhân viên' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('shows an administrator as covering all cinemas', async () => {
    fetchMock.mockImplementation(api(() => reply(200, ticket), { role: 'admin', cinemaId: null }));
    openPage();
    expect(await screen.findByText('Trần Nhân Viên Soát Vé · Tất cả cụm rạp')).toBeInTheDocument();
  });

  it('checks in a scanned ticket and lists it in the session history', async () => {
    openPage();
    await screen.findByLabelText('QR giả lập');
    scan(qr);

    expect(await screen.findByText('Hợp lệ — mời khách vào')).toBeInTheDocument();
    expect(screen.getByText('Mưa Đỏ · 2D')).toBeInTheDocument();
    expect(screen.getAllByText('A1, A2')).toHaveLength(2);
    const [[, options]] = checkInCalls();
    expect(JSON.parse(options.body)).toEqual({ bookingCode: ticket.bookingCode, verificationToken: 'signed-token' });
    expect(options.method).toBe('POST');
    expect(screen.queryByText('Chưa có vé nào được soát trong phiên này.')).not.toBeInTheDocument();
  });

  it('rejects a QR that is not a ticket without calling the API', async () => {
    openPage();
    await screen.findByLabelText('QR giả lập');
    scan('{"hello":"world"}');
    expect(await screen.findByText('Mã QR này không phải vé của hệ thống.')).toBeInTheDocument();
    expect(checkInCalls()).toHaveLength(0);
  });

  it('warns when a ticket was already used and says when', async () => {
    fetchMock.mockImplementation(api(() => reply(409, null, { code: 'ALREADY_CHECKED_IN', message: 'x', details: { checkedInAt: '2026-12-16T12:00:00.000Z' } })));
    openPage();
    await screen.findByLabelText('QR giả lập');
    scan(qr);

    expect(await screen.findByText('Không hợp lệ')).toBeInTheDocument();
    expect(screen.getByText('Vé này đã được soát trước đó.')).toBeInTheDocument();
    expect(screen.getByText(/^Đã soát lúc/)).toBeInTheDocument();
  });

  it('flags a forged QR so the guest is not let in', async () => {
    fetchMock.mockImplementation(api(() => reply(422, null, { code: 'INVALID_TICKET_QR', message: 'x' })));
    openPage();
    await screen.findByLabelText('QR giả lập');
    scan(qr);
    expect(await screen.findByText(/Mã QR không hợp lệ hoặc đã bị chỉnh sửa/)).toBeInTheDocument();
  });

  it('checks in a booking code typed by hand and clears the field', async () => {
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Nhập mã' }));
    const field = screen.getByLabelText('Mã đặt chỗ');
    fireEvent.change(field, { target: { value: ' K47A-QAXP-820 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Soát vé' }));

    expect(await screen.findByText('Hợp lệ — mời khách vào')).toBeInTheDocument();
    expect(JSON.parse(checkInCalls()[0][1].body)).toEqual({ bookingCode: 'K47A-QAXP-820' });
    await waitFor(() => expect(field).toHaveValue(''));
  });

  it('validates an empty booking code before calling the API', async () => {
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Nhập mã' }));
    fireEvent.click(screen.getByRole('button', { name: 'Soát vé' }));
    expect(await screen.findByText('Vui lòng nhập mã đặt chỗ.')).toBeInTheDocument();
    expect(checkInCalls()).toHaveLength(0);
  });

  it('keeps the typed code when the ticket is refused', async () => {
    fetchMock.mockImplementation(api(() => reply(404, null, { code: 'BOOKING_NOT_FOUND', message: 'x' })));
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Nhập mã' }));
    fireEvent.change(screen.getByLabelText('Mã đặt chỗ'), { target: { value: 'NOPE-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Soát vé' }));

    expect(await screen.findByText(/Không tìm thấy vé tại rạp này/)).toBeInTheDocument();
    expect(screen.getByLabelText('Mã đặt chỗ')).toHaveValue('NOPE-123');
  });

  it('offers managers a way back to the admin portal', async () => {
    fetchMock.mockImplementation(api(() => reply(200, ticket), { role: 'manager' }));
    openPage();
    expect(await screen.findByRole('link', { name: 'Về trang quản trị' })).toHaveAttribute('href', '/admin');
  });
});
