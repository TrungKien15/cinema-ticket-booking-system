import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import QRCode from 'qrcode';
import { lookupBookingTicket } from '../../../api/bookingLookupApi.js';
import { ApiError } from '../../../api/client.js';
import { getConfirmationStorageKey } from '../payment/paymentConfig.js';
import { ConfirmationPage } from './ConfirmationPage.jsx';

vi.mock('../../../api/bookingLookupApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    lookupBookingTicket: vi.fn(),
  };
});

function buildSampleSnapshot(overrides = {}) {
  return {
    bookingId: 'bk-confirm-1',
    bookingCode: 'CIN2026QR',
    showtimeId: 'st-confirm-1',
    movieTitle: 'Địa Đạo: Mặt Trời Trong Bóng Tối',
    cinemaName: 'CGV Sư Vạn Hạnh',
    cinemaAddress: '11 Sư Vạn Hạnh, Quận 10, TP.HCM',
    roomName: 'Phòng 02',
    format: '2D',
    startsAt: '2026-12-20T12:30:00.000Z',
    seats: [
      { id: 'E5', rowLabel: 'E', seatNumber: 5, seatType: 'vip', priceVnd: 110000 },
      { id: 'E6', rowLabel: 'E', seatNumber: 6, seatType: 'vip', priceVnd: 110000 },
    ],
    combos: [{ id: 'cb-1', name: 'Combo Bắp Phô Mai', unitPriceVnd: 85000, quantity: 1 }],
    customerInfo: {
      fullName: 'Nguyễn Công Nguyên',
      email: 'nguyen@example.com',
      phoneNumber: '0901234567',
    },
    seatTotal: 220000,
    comboTotal: 85000,
    grandTotal: 305000,
    paymentMethod: 'e_wallet',
    transactionCode: 'TXN998877',
    paidAt: '2026-12-15T10:15:00.000Z',
    verificationToken: 'verify-tok-xyz',
    ...overrides,
  };
}

function renderConfirmationRoute(initialEntry) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/booking/confirmation/:bookingCode" element={<ConfirmationPage />} />
          <Route path="/lookup" element={<div>Trang tra cứu</div>} />
          <Route path="/movies" element={<div>Danh sách phim</div>} />
          <Route path="/" element={<div>Trang chủ</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ConfirmationPage & E-Ticket QR (Ng3.3)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.clearAllMocks();
    lookupBookingTicket.mockReset().mockRejectedValue(new ApiError('Offline', 0, 'REQUEST_FAILED'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders full e-ticket details from router state snapshot and keeps single bookingCode node', () => {
    const snapshot = buildSampleSnapshot();
    renderConfirmationRoute({
      pathname: `/booking/confirmation/${snapshot.bookingCode}`,
      state: { booking: snapshot },
    });

    expect(screen.getByText('Đặt vé thành công!')).toBeInTheDocument();
    expect(screen.getByText('CIN2026QR')).toBeInTheDocument();
    expect(screen.getByText('Địa Đạo: Mặt Trời Trong Bóng Tối')).toBeInTheDocument();
    expect(screen.getByText(/CGV Sư Vạn Hạnh — Phòng 02/)).toBeInTheDocument();
    expect(screen.getByText('E5')).toBeInTheDocument();
    expect(screen.getByText('E6')).toBeInTheDocument();
    expect(screen.getByText(/Combo Bắp Phô Mai × 1/)).toBeInTheDocument();
    expect(screen.getAllByText('nguyen@example.com').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/305\.000\s*[đ₫]/)).toBeInTheDocument();
  });

  it('renders accessible inline SVG QR code inside printable TicketCard wrapper', () => {
    const snapshot = buildSampleSnapshot();
    const { container } = renderConfirmationRoute({
      pathname: `/booking/confirmation/${snapshot.bookingCode}`,
      state: { booking: snapshot },
    });

    const printableCard = container.querySelector('[data-ticket-printable="true"]');
    expect(printableCard).not.toBeNull();

    const qrSvg = screen.getByRole('img', {
      name: /Mã QR vé điện tử cho mã đặt chỗ CIN2026QR/,
    });
    expect(qrSvg.tagName.toLowerCase()).toBe('svg');
  });

  it('renders QR <img> when qrImageUrl is supplied by backend/snapshot', () => {
    const snapshot = buildSampleSnapshot({
      qrImageUrl: 'data:image/png;base64,ZmFrZV9xcl9wbmc=',
    });

    renderConfirmationRoute({
      pathname: `/booking/confirmation/${snapshot.bookingCode}`,
      state: { booking: snapshot },
    });

    const qrImg = screen.getByRole('img', {
      name: /Mã QR vé điện tử cho mã đặt chỗ CIN2026QR/,
    });
    expect(qrImg.tagName.toLowerCase()).toBe('img');
    expect(qrImg).toHaveAttribute('src', 'data:image/png;base64,ZmFrZV9xcl9wbmc=');
  });

  it('copies booking code on click and tolerates clipboard rejection safely', async () => {
    const snapshot = buildSampleSnapshot();
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Denied'));

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    renderConfirmationRoute({
      pathname: `/booking/confirmation/${snapshot.bookingCode}`,
      state: { booking: snapshot },
    });

    fireEvent.click(screen.getByRole('button', { name: /Sao chép mã đặt chỗ/ }));
    expect(writeText).toHaveBeenCalledWith('CIN2026QR');
    await waitFor(() => {
      expect(screen.getByText('Đã sao chép')).toBeInTheDocument();
    });

    // Second click should not throw even when clipboard rejects
    fireEvent.click(screen.getByRole('button', { name: /sao chép mã đặt chỗ/i }));
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('invokes window.print when clicking In vé button', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const snapshot = buildSampleSnapshot();

    renderConfirmationRoute({
      pathname: `/booking/confirmation/${snapshot.bookingCode}`,
      state: { booking: snapshot },
    });

    fireEvent.click(screen.getByRole('button', { name: /In vé/ }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('downloads QR code and updates button feedback on Tải mã QR click', async () => {
    vi.spyOn(QRCode, 'toDataURL').mockResolvedValueOnce('data:image/png;base64,aGVsbG8=');
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const snapshot = buildSampleSnapshot();

    renderConfirmationRoute({
      pathname: `/booking/confirmation/${snapshot.bookingCode}`,
      state: { booking: snapshot },
    });

    fireEvent.click(screen.getByRole('button', { name: /Tải mã QR/ }));
    await waitFor(() => {
      expect(screen.getByText('Đã tải mã QR')).toBeInTheDocument();
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('defensively removes leftover booking_${showtimeId} from sessionStorage on mount', async () => {
    const snapshot = buildSampleSnapshot({ showtimeId: 'st-cleanup-99' });
    window.sessionStorage.setItem('booking_st-cleanup-99', JSON.stringify({ holdToken: 'old' }));
    window.sessionStorage.setItem(
      getConfirmationStorageKey(snapshot.bookingCode),
      JSON.stringify(snapshot),
    );

    renderConfirmationRoute(`/booking/confirmation/${snapshot.bookingCode}`);

    await waitFor(() => {
      expect(window.sessionStorage.getItem('booking_st-cleanup-99')).toBeNull();
    });
    expect(screen.getByText('CIN2026QR')).toBeInTheDocument();
  });

  it('fetches ticket details via lookupBookingTicket when opened via direct URL', async () => {
    lookupBookingTicket.mockResolvedValueOnce({
      bookingCode: 'DIRECT99',
      movieTitle: 'Mưa Đỏ',
      cinemaName: 'Galaxy Nguyễn Du',
      cinemaAddress: '116 Nguyễn Du, Q1',
      roomName: 'Phòng 05',
      format: 'IMAX',
      startsAt: '2026-12-22T14:00:00.000Z',
      status: 'confirmed',
      totalAmountVnd: 260000,
      paidAt: '2026-12-15T12:00:00.000Z',
      seats: ['G1', 'G2'],
      combos: [],
    });

    renderConfirmationRoute('/booking/confirmation/DIRECT99');

    expect(await screen.findByText('DIRECT99')).toBeInTheDocument();
    expect(screen.getByText('Mưa Đỏ')).toBeInTheDocument();
    expect(screen.getByText('116 Nguyễn Du, Q1')).toBeInTheDocument();
    expect(screen.getByText('G1')).toBeInTheDocument();
    expect(screen.getByText('G2')).toBeInTheDocument();
    expect(screen.getByText(/260\.000\s*[đ₫]/)).toBeInTheDocument();
    expect(lookupBookingTicket).toHaveBeenCalledWith({ bookingCode: 'DIRECT99' });
  });

  it('displays destructive error alert when direct URL booking lookup fails with BOOKING_NOT_FOUND', async () => {
    lookupBookingTicket.mockRejectedValueOnce(
      new ApiError('Not found', 404, 'BOOKING_NOT_FOUND'),
    );

    renderConfirmationRoute('/booking/confirmation/MISSING01');

    expect(await screen.findByText('Không thể tải thông tin vé điện tử')).toBeInTheDocument();
    expect(screen.getByText('Không tìm thấy vé theo mã đặt chỗ.')).toBeInTheDocument();
  });

  it.each([
    ['cancelled', {}, 'Vé đã hủy'],
    ['expired', {}, 'Đơn đặt vé đã hết hạn'],
    ['checked_in', {}, 'Vé đã được soát'],
    ['pending', {}, 'Đang chờ xác nhận thanh toán'],
    ['confirmed', { showtimeCancelled: true }, 'Vé không còn sử dụng được'],
  ])('does not present a %s ticket as usable', async (status, extra, title) => {
    // The snapshot saved in this tab still says that the ticket is fine.
    const snapshot = buildSampleSnapshot({ status: 'confirmed' });
    lookupBookingTicket.mockResolvedValue({ status, paidAt: snapshot.paidAt, showtimeCancelled: false, ...extra });
    renderConfirmationRoute({ pathname: `/booking/confirmation/${snapshot.bookingCode}`, state: { booking: snapshot } });

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.queryByText('Đặt vé thành công!')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Mã QR/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/đã được gửi tới email/)).not.toBeInTheDocument();
  });

  it('syncs a pending local snapshot to confirmed via lookupBookingTicket and updates sessionStorage', async () => {
    const pendingSnapshot = buildSampleSnapshot({ status: 'pending', paidAt: null });
    lookupBookingTicket.mockResolvedValueOnce({
      bookingCode: pendingSnapshot.bookingCode,
      movieTitle: pendingSnapshot.movieTitle,
      cinemaName: pendingSnapshot.cinemaName,
      cinemaAddress: pendingSnapshot.cinemaAddress,
      roomName: pendingSnapshot.roomName,
      format: pendingSnapshot.format,
      startsAt: pendingSnapshot.startsAt,
      status: 'confirmed',
      totalAmountVnd: pendingSnapshot.grandTotal,
      paidAt: '2026-12-24T08:00:00.000Z',
      seats: ['E5', 'E6'],
      showtimeCancelled: false,
    });

    renderConfirmationRoute({
      pathname: `/booking/confirmation/${pendingSnapshot.bookingCode}`,
      state: { booking: pendingSnapshot },
    });

    expect(await screen.findByText('Đã xác nhận')).toBeInTheDocument();
    expect(lookupBookingTicket).toHaveBeenCalledWith({ bookingCode: pendingSnapshot.bookingCode });

    const persisted = JSON.parse(
      window.sessionStorage.getItem(getConfirmationStorageKey(pendingSnapshot.bookingCode))
    );
    expect(persisted.status).toBe('confirmed');
    expect(persisted.paidAt).toBe('2026-12-24T08:00:00.000Z');
  });
});
