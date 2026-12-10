import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { router } from '@/routes';

const lookup = vi.fn();
const bookingCode = 'K47A-QAXP-820';
const ticket = {
  bookingCode,
  movieTitle: 'Mưa Đỏ',
  cinemaName: 'Cinema Quận 1',
  cinemaAddress: '123 Nguyễn Huệ',
  roomName: 'Phòng 01',
  startsAt: '2026-12-07T12:30:00.000Z',
  format: '2D',
  status: 'confirmed',
  seats: ['A1', 'A2'],
  totalAmountVnd: 190_000,
  paidAt: '2026-12-07T03:00:00.000Z',
  showtimeCancelled: false,
};

function reply(status, data) {
  return new Response(JSON.stringify(data), { status });
}

function submit(page, code = bookingCode) {
  fireEvent.change(page.getByLabelText('Mã đặt chỗ'), { target: { value: code } });
  fireEvent.click(page.getByRole('button', { name: 'Tra cứu vé' }));
}

async function openLookup() {
  await act(() => router.navigate('/lookup'));
  render(<App />);
  return within(await screen.findByRole('main'));
}

describe('Ticket lookup page', () => {
  beforeEach(() => {
    lookup.mockReset();
    vi.stubGlobal('fetch', (url, options) => url.endsWith('/auth/refresh')
      ? Promise.resolve(reply(401, { success: false }))
      : lookup(url, options));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('rejects blank codes without contacting the booking API', async () => {
    const page = await openLookup();
    submit(page, '   ');

    expect(await page.findByText('Vui lòng nhập mã đặt chỗ.')).toBeInTheDocument();
    expect(page.getByLabelText('Mã đặt chỗ')).toHaveAttribute('aria-invalid', 'true');
    expect(lookup).not.toHaveBeenCalled();
  });

  it('uses the guest endpoint and shows movie, seats, local time and paid status', async () => {
    lookup.mockResolvedValue(reply(200, { success: true, data: ticket }));
    const page = await openLookup();
    submit(page, ` ${bookingCode} `);

    expect(await page.findByRole('heading', { name: 'Mưa Đỏ' })).toBeInTheDocument();
    expect(page.getByText('Cinema Quận 1')).toBeInTheDocument();
    expect(page.getByText('A1, A2')).toBeInTheDocument();
    expect(page.getByText(/19:30/)).toBeInTheDocument();
    expect(page.getByText(/190\.000/)).toBeInTheDocument();
    expect(page.getByText('Đã thanh toán')).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledExactlyOnceWith(expect.stringMatching('/bookings/lookup$'), expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ bookingCode }),
      credentials: 'omit',
      cache: 'no-store',
    }));
  });

  it('prints a confirmed, paid ticket', async () => {
    lookup.mockResolvedValue(reply(200, { success: true, data: ticket }));
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const page = await openLookup();
    submit(page);

    fireEvent.click(await page.findByRole('button', { name: 'In vé' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a booking pending payment', { status: 'pending', paidAt: null }, 'Chưa ghi nhận thanh toán'],
    ['a cancelled booking', { status: 'cancelled' }, 'Đã hủy'],
    ['a cancelled showtime', { showtimeCancelled: true }, 'Suất chiếu đã hủy.'],
  ])('does not print %s', async (_description, changes, statusText) => {
    lookup.mockResolvedValue(reply(200, { success: true, data: { ...ticket, ...changes } }));
    const page = await openLookup();
    submit(page);

    expect(await page.findByText(statusText)).toBeInTheDocument();
    expect(page.queryByRole('button', { name: 'In vé' })).not.toBeInTheDocument();
  });

  it('reports an unknown booking and allows retrying', async () => {
    lookup.mockResolvedValueOnce(reply(404, { success: false, error: { code: 'BOOKING_NOT_FOUND' } }));
    lookup.mockResolvedValueOnce(reply(200, { success: true, data: ticket }));
    const page = await openLookup();
    submit(page, 'OTHER-BOOKING');

    expect(await page.findByRole('alert')).toHaveTextContent('Không tìm thấy vé theo mã đặt chỗ.');
    submit(page);
    expect(await page.findByRole('heading', { name: 'Mưa Đỏ' })).toBeInTheDocument();
  });

  it('handles a failed request without displaying a stale result', async () => {
    lookup.mockResolvedValueOnce(reply(200, { success: true, data: ticket }));
    lookup.mockRejectedValueOnce(new TypeError('Network error'));
    const page = await openLookup();
    submit(page);
    await page.findByRole('heading', { name: 'Mưa Đỏ' });

    submit(page, 'OTHER-BOOKING');
    expect(await page.findByRole('alert')).toHaveTextContent('Chưa thể tra cứu vé. Vui lòng thử lại.');
    expect(page.queryByRole('heading', { name: 'Mưa Đỏ' })).not.toBeInTheDocument();
  });
});
