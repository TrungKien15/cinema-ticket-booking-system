import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { router } from '@/routes';

const id = (n) => `10000000-0000-4000-8000-00000000000${n}`;
const user = {
  id: id(1), email: 'khach@example.test', fullName: 'Trần Khách Hàng', phoneNumber: null,
  role: 'customer', cinemaId: null, status: 'active', emailVerifiedAt: '2026-12-01T00:00:00.000Z',
};
const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
const booking = {
  id: id(2), movieId: id(3), bookingCode: 'CINAAA111', movieTitle: 'Mai', posterUrl: '/posters/mai.svg',
  cinemaName: 'Cinema Quận 1', cinemaAddress: '123 Nguyễn Huệ', roomName: 'Phòng 01', startsAt: inDays(3),
  format: '2D', status: 'confirmed', seats: ['A1', 'A2'], totalAmountVnd: 190_000,
  paidAt: inDays(-1), createdAt: inDays(-1), showtimeCancelled: false,
};
const past = { ...booking, id: id(4), bookingCode: 'CINBBB222', movieTitle: 'Đào, Phở và Piano', status: 'checked_in', startsAt: inDays(-3) };
const cancelled = {
  bookingId: booking.id, bookingCode: booking.bookingCode, status: 'cancelled', refundPercentage: 100,
  refundAmountVnd: 190_000, refundId: id(5), cancelledAt: new Date().toISOString(), policyApplied: 'BEFORE_24H_FULL_REFUND',
};

const api = vi.fn();
let signedIn;
const reply = (status, payload) => new Response(JSON.stringify(payload), { status });
const ok = (data, meta) => reply(200, { success: true, data, meta });
const page = (items, meta) => ok(items, { page: 1, pageSize: 10, total: items.length, totalPages: 1, ...meta });
const callsTo = (path) => api.mock.calls.filter(([url]) => url.includes(path));

const showModal = HTMLDialogElement.prototype.showModal;
beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; });
afterAll(() => { HTMLDialogElement.prototype.showModal = showModal; });

beforeEach(() => {
  signedIn = true;
  api.mockReset().mockImplementation(async (url) => {
    if (url.endsWith('/auth/me')) return ok({ user });
    if (url.includes('/bookings/me')) return page([booking, past]);
    return reply(404, { success: false });
  });
  vi.stubGlobal('fetch', async (url, options) => {
    if (url.endsWith('/auth/refresh')) return signedIn ? ok({ accessToken: 'customer-session' }) : reply(401, { success: false });
    if (url.endsWith('/auth/logout')) return ok({ loggedOut: true });
    return api(url, options);
  });
});
afterEach(() => vi.unstubAllGlobals());

async function openPage(path) {
  await act(() => router.navigate(path));
  render(<App />);
  return within(await screen.findByRole('main'));
}

describe('Account pages', () => {
  it('sends guests to login without calling the account API', async () => {
    signedIn = false;
    const main = await openPage('/account/bookings');
    expect(await main.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ returnTo: '/account/bookings' });
    expect(api).not.toHaveBeenCalled();
  });

  it('opens from the header and shows the profile', async () => {
    await openPage('/lookup');
    fireEvent.click(await screen.findByRole('link', { name: 'Tài khoản' }));
    expect(await screen.findByText('Trần Khách Hàng')).toBeInTheDocument();
    expect(screen.getByText('khach@example.test')).toBeInTheDocument();
    expect(screen.getByText('Chưa cập nhật')).toBeInTheDocument();
  });

  it('checks a new password before calling the API', async () => {
    const main = await openPage('/account');
    fireEvent.change(await main.findByLabelText('Mật khẩu hiện tại'), { target: { value: 'Cinema2026' } });
    fireEvent.change(main.getByLabelText('Mật khẩu mới'), { target: { value: 'Cinema2027' } });
    fireEvent.change(main.getByLabelText('Nhập lại mật khẩu mới'), { target: { value: 'Cinema2028' } });
    fireEvent.click(main.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(await main.findByText('Mật khẩu nhập lại không khớp')).toBeInTheDocument();
    expect(callsTo('/auth/change-password')).toHaveLength(0);
  });

  async function changePassword(main) {
    fireEvent.change(await main.findByLabelText('Mật khẩu hiện tại'), { target: { value: 'Cinema2026' } });
    fireEvent.change(main.getByLabelText('Mật khẩu mới'), { target: { value: 'Cinema2027' } });
    fireEvent.change(main.getByLabelText('Nhập lại mật khẩu mới'), { target: { value: 'Cinema2027' } });
    fireEvent.click(main.getByRole('button', { name: 'Đổi mật khẩu' }));
  }

  it('signs out and asks for a new login after the password changes', async () => {
    const main = await openPage('/account');
    api.mockImplementation(async () => ok({ passwordChanged: true }));
    await changePassword(main);

    expect(await screen.findByText('Đã đổi mật khẩu. Vui lòng đăng nhập lại.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    const [[, request]] = callsTo('/auth/change-password');
    expect(JSON.parse(request.body)).toEqual({ currentPassword: 'Cinema2026', newPassword: 'Cinema2027' });
    expect(request.headers.Authorization).toBe('Bearer customer-session');
  });

  it('reports a wrong current password and stays signed in', async () => {
    const main = await openPage('/account');
    api.mockImplementation(async () => reply(401, { success: false, error: { code: 'INVALID_CREDENTIALS' } }));
    await changePassword(main);
    expect(await main.findByText('Mật khẩu hiện tại không đúng.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/account');
  });
});

describe('Booking history', () => {
  it('lists bookings and offers actions only where they apply', async () => {
    const main = await openPage('/account/bookings');
    expect(await main.findByText('Đào, Phở và Piano')).toBeInTheDocument();
    expect(main.getByRole('link', { name: 'Xem vé CINAAA111' })).toHaveAttribute('href', '/booking/confirmation/CINAAA111');
    expect(main.getByRole('button', { name: 'Hủy vé CINAAA111' })).toBeInTheDocument();
    expect(main.queryByRole('link', { name: 'Xem vé CINBBB222' })).not.toBeInTheDocument();
    expect(main.queryByRole('button', { name: 'Hủy vé CINBBB222' })).not.toBeInTheDocument();
    expect(callsTo('/bookings/me')[0][1].headers.Authorization).toBe('Bearer customer-session');
  });

  it('filters by status from the first page', async () => {
    const main = await openPage('/account/bookings?page=1');
    await main.findByText('Mai');
    api.mockImplementation(async () => page([]));
    fireEvent.change(main.getByLabelText('Trạng thái'), { target: { value: 'cancelled' } });
    expect(await main.findByText('Không có vé nào ở trạng thái này.')).toBeInTheDocument();
    const params = new URL(callsTo('/bookings/me').at(-1)[0]).searchParams;
    expect(Object.fromEntries(params)).toEqual({ page: '1', pageSize: '10', status: 'cancelled' });
  });

  it('cancels only after confirmation, then reloads the history', async () => {
    const main = await openPage('/account/bookings');
    fireEvent.click(await main.findByRole('button', { name: 'Hủy vé CINAAA111' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Hủy vé CINAAA111?' }));
    expect(dialog.getByText(/Hoàn tiền dự kiến: 190\.000/)).toBeInTheDocument();
    expect(callsTo('/cancel')).toHaveLength(0);

    api.mockImplementation(async (url) => (url.endsWith('/cancel') ? ok(cancelled) : page([{ ...booking, status: 'cancelled' }])));
    fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận hủy vé' }));

    expect(await main.findByRole('status')).toHaveTextContent(/Đã hủy vé CINAAA111\. Số tiền hoàn: 190\.000/);
    expect(await main.findByText('Đã hủy', { selector: 'span' })).toBeInTheDocument();
    expect(callsTo(`/bookings/${booking.id}/cancel`)).toHaveLength(1);
    expect(main.queryByRole('button', { name: 'Hủy vé CINAAA111' })).not.toBeInTheDocument();
  });

  it('keeps the dialog open with the reason when the API refuses', async () => {
    const main = await openPage('/account/bookings');
    fireEvent.click(await main.findByRole('button', { name: 'Hủy vé CINAAA111' }));
    api.mockImplementation(async () => reply(409, { success: false, error: { code: 'BOOKING_ALREADY_CHECKED_IN', message: 'Vé đã soát vào rạp nên không thể hủy' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy vé' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vé đã soát vào rạp nên không thể hủy');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('offers a retry when the history cannot be loaded', async () => {
    api.mockImplementationOnce(async () => reply(500, { success: false }));
    const main = await openPage('/account/bookings');
    fireEvent.click(await main.findByRole('button', { name: 'Thử lại' }));
    expect(await main.findByText('Mai')).toBeInTheDocument();
  });
});
