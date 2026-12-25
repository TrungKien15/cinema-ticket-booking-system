import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import * as paymentApi from '@/api/paymentApi';
import { ApiError } from '@/api/client';
import { BookingProvider } from '../context/BookingProvider';
import { useBooking } from '../context/bookingContext';
import { getBookingStorageKey } from '../context/bookingReducer';
import { ConfirmationPage } from '../confirmation/ConfirmationPage';
import { PaymentReturnPage } from './PaymentReturnPage';
import { PaymentStep } from './PaymentStep';
import { getConfirmationStorageKey } from './paymentConfig';

vi.mock('@/api/paymentApi', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    __actualUsePayBooking: actual.usePayBooking,
    __actualUseBookingPaymentStatus: actual.useBookingPaymentStatus,
    usePayBooking: vi.fn((...args) => actual.usePayBooking(...args)),
    useBookingPaymentStatus: vi.fn((...args) => actual.useBookingPaymentStatus(...args)),
  };
});

const SHOWTIME_ID = 'showtime-payment-test';
const SAMPLE_SHOWTIME = {
  id: SHOWTIME_ID,
  movieTitle: 'Địa Đạo: Mặt Trời Trong Bóng Tối',
  cinemaName: 'CinemaHub Nguyễn Văn Cừ',
  roomName: 'Phòng Chiếu 01',
  format: '2D',
  startsAt: '2026-12-20T12:30:00.000Z',
};

function seedStep4Session(extra = {}) {
  window.sessionStorage.setItem(
    getBookingStorageKey(SHOWTIME_ID),
    JSON.stringify({
      showtimeId: SHOWTIME_ID,
      currentStep: 4,
      selectedSeats: [
        { id: 'seat-a1', rowLabel: 'A', seatNumber: 1, seatCode: 'A1', seatType: 'standard', priceVnd: 95000 },
      ],
      selectedCombos: [
        { id: 'combo-solo', name: 'Combo Solo', unitPriceVnd: 85000, quantity: 1 },
      ],
      customerInfo: {
        fullName: 'Nguyễn Công Nguyên',
        email: 'nguyen@example.com',
        phoneNumber: '0912345678',
        isGuest: true,
      },
      holdToken: 'hold-tok-payment',
      holdExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      bookingId: 'bk-uuid-1234',
      bookingCode: 'CIN2026',
      transactionCode: 'tx-uuid-1234',
      paymentAttemptId: '11111111-1111-4111-8111-111111111111',
      paymentExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      ...extra,
    })
  );
}

function AttemptProbe() {
  const { state } = useBooking();
  return <span data-testid="probe-attempt-id">{state.paymentAttemptId ?? ''}</span>;
}

function renderPaymentStep({ onHoldExpired = vi.fn(), onCancelSession = vi.fn() } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      {
        path: '/booking/:showtimeId',
        element: (
          <BookingProvider showtimeId={SHOWTIME_ID}>
            <AttemptProbe />
            <PaymentStep
              showtime={SAMPLE_SHOWTIME}
              onHoldExpired={onHoldExpired}
              onCancelSession={onCancelSession}
            />
          </BookingProvider>
        ),
      },
      {
        path: '/booking/confirmation/:bookingCode',
        element: <ConfirmationPage />,
      },
    ],
    { initialEntries: [`/booking/${SHOWTIME_ID}`] }
  );

  return {
    onHoldExpired,
    onCancelSession,
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    ),
  };
}

function renderPaymentReturn(url) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      { path: '/booking/payment-return', element: <PaymentReturnPage /> },
      { path: '/booking/confirmation/:bookingCode', element: <ConfirmationPage /> },
      { path: '/booking/:showtimeId', element: <div>Trang Chọn Ghế</div> },
      { path: '/lookup', element: <div>Trang Tra Cứu</div> },
      { path: '/movies', element: <div>Trang Phim</div> },
    ],
    { initialEntries: [url] }
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

describe('PaymentStep & PaymentReturnPage (Ng3.2)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    seedStep4Session();
    vi.clearAllMocks();
    paymentApi.usePayBooking.mockImplementation((...args) =>
      paymentApi.__actualUsePayBooking(...args)
    );
    paymentApi.useBookingPaymentStatus.mockImplementation((...args) =>
      paymentApi.__actualUseBookingPaymentStatus(...args)
    );
  });

  it('renders payment methods, simulation outcome selector, and locked PaymentSummary', () => {
    renderPaymentStep();

    expect(screen.getByText('Bước 4: Thanh toán giả lập')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Ví điện tử/i })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Chuyển khoản ngân hàng/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Thẻ thanh toán/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Chế độ mô phỏng cổng thanh toán/i)).toBeInTheDocument();

    expect(screen.getByText('CIN2026')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Công Nguyên')).toBeInTheDocument();
    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(screen.getByText('Combo Solo × 1')).toBeInTheDocument();
    expect(screen.getByTestId('payment-grand-total')).toHaveTextContent(/180\.000/);
    expect(screen.getByText(/Đơn đã khóa số tiền thanh toán/i)).toBeInTheDocument();
  });

  it('enforces Step 4 lock when transactionCode is active and supports switching payment methods', () => {
    renderPaymentStep();

    expect(screen.queryByRole('button', { name: 'Quay lại thông tin' })).not.toBeInTheDocument();

    const bankRadio = screen.getByRole('radio', { name: /Chuyển khoản ngân hàng/i });
    fireEvent.click(bankRadio);
    expect(bankRadio).toBeChecked();
  });

  it('completes succeeded payment, clears sessionStorage before navigating replace, and shows ConfirmationPage', async () => {
    const { router } = renderPaymentStep();

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    expect(await screen.findByText('Đặt vé thành công!')).toBeInTheDocument();
    expect(screen.getByText('CIN2026')).toBeInTheDocument();
    expect(screen.getByText('Địa Đạo: Mặt Trời Trong Bóng Tối')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/booking/confirmation/CIN2026');

    expect(window.sessionStorage.getItem(getBookingStorageKey(SHOWTIME_ID))).toBeNull();
    const savedConfirm = JSON.parse(
      window.sessionStorage.getItem(getConfirmationStorageKey('CIN2026'))
    );
    expect(savedConfirm.bookingCode).toBe('CIN2026');
    expect(savedConfirm.grandTotal).toBe(180000);
  });

  it('handles failed simulated outcome by displaying error alert and rotating attemptId', async () => {
    renderPaymentStep();

    const initialAttemptId = screen.getByTestId('probe-attempt-id').textContent;
    fireEvent.change(screen.getByLabelText(/Chế độ mô phỏng cổng thanh toán/i), {
      target: { value: 'failed' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    expect(await screen.findByText(/Thanh toán chưa thành công/i)).toBeInTheDocument();
    expect(screen.getByText(/Giao dịch bị cổng thanh toán từ chối/i)).toBeInTheDocument();
    expect(screen.getByTestId('probe-attempt-id').textContent).not.toBe(initialAttemptId);
    expect(screen.getByText('Bước 4: Thanh toán giả lập')).toBeInTheDocument();
  });

  it('handles insufficient_funds outcome and allows successful retry afterwards', async () => {
    renderPaymentStep();

    const selectEl = screen.getByLabelText(/Chế độ mô phỏng cổng thanh toán/i);
    fireEvent.change(selectEl, { target: { value: 'insufficient_funds' } });
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    expect(await screen.findByText(/không đủ số dư/i)).toBeInTheDocument();

    fireEvent.change(selectEl, { target: { value: 'succeeded' } });
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    expect(await screen.findByText('Đặt vé thành công!')).toBeInTheDocument();
  });

  it('triggers onHoldExpired on 410 / HOLD_EXPIRED / PAYMENT_INTENT_EXPIRED server error', async () => {
    const onHoldExpired = vi.fn();
    paymentApi.usePayBooking.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockRejectedValue(
        new ApiError('Phiên thanh toán đã hết hạn', 409, 'PAYMENT_INTENT_EXPIRED')
      ),
    });

    renderPaymentStep({ onHoldExpired });

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    await waitFor(() => {
      expect(onHoldExpired).toHaveBeenCalledTimes(1);
    });
  });

  it('rotates attemptId and displays conflict message on 409 PAYMENT_ATTEMPT_CONFLICT', async () => {
    paymentApi.usePayBooking.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockRejectedValue(
        new ApiError('Mã lần thử đã được sử dụng với thông tin khác', 409, 'PAYMENT_ATTEMPT_CONFLICT')
      ),
    });

    renderPaymentStep();

    const prevAttempt = screen.getByTestId('probe-attempt-id').textContent;
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    expect(
      await screen.findByText('Mã lần thử đã được sử dụng với thông tin khác')
    ).toBeInTheDocument();
    expect(screen.getByTestId('probe-attempt-id').textContent).not.toBe(prevAttempt);
  });

  it('opens confirmation dialog on cancel session and calls onCancelSession when confirmed', async () => {
    const onCancelSession = vi.fn();
    renderPaymentStep({ onCancelSession });

    fireEvent.click(screen.getByRole('button', { name: /Hủy phiên & chọn lại/i }));
    expect(await screen.findByText(/Hủy phiên thanh toán hiện tại\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));
    await waitFor(() => {
      expect(screen.queryByText(/Hủy phiên thanh toán hiện tại\?/i)).not.toBeInTheDocument();
    });
    expect(onCancelSession).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Hủy phiên & chọn lại/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận hủy phiên' }));

    await waitFor(() => {
      expect(onCancelSession).toHaveBeenCalledTimes(1);
    });
  });

  it('verifies PaymentReturnPage redirect on confirmed status and error state on missing or failed booking', async () => {
    const { unmount } = renderPaymentReturn('/booking/payment-return');
    expect(screen.getByText(/Thiếu thông tin xác minh thanh toán/i)).toBeInTheDocument();
    unmount();

    paymentApi.useBookingPaymentStatus.mockReturnValueOnce({
      isLoading: false,
      isError: false,
      data: {
        bookingId: 'bk-ret-1',
        bookingCode: 'CINRET01',
        status: 'confirmed',
        totalAmountVnd: 180000,
        seats: ['A1'],
        combos: [],
      },
    });

    renderPaymentReturn(
      `/booking/payment-return?bookingId=bk-ret-1&bookingCode=CINRET01&showtimeId=${SHOWTIME_ID}`
    );

    expect(await screen.findByText('Đặt vé thành công!')).toBeInTheDocument();
    expect(screen.getByText('CINRET01')).toBeInTheDocument();
    expect(window.sessionStorage.getItem(getBookingStorageKey(SHOWTIME_ID))).toBeNull();
  });

  it('keeps verifying spinner on PaymentReturnPage while status is still pending webhook delivery', () => {
    paymentApi.useBookingPaymentStatus.mockReturnValueOnce({
      isLoading: false,
      isError: false,
      data: {
        bookingId: 'bk-ret-pending',
        bookingCode: 'CINPEND1',
        status: 'pending',
      },
    });

    renderPaymentReturn(
      `/booking/payment-return?bookingId=bk-ret-pending&bookingCode=CINPEND1&showtimeId=${SHOWTIME_ID}`
    );

    expect(screen.getByText(/Đang xác minh kết quả thanh toán/i)).toBeInTheDocument();
    expect(screen.queryByText(/Xác minh thanh toán không thành công/i)).not.toBeInTheDocument();
  });

  it('disables payment method radios, outcome select, and cancel button while payment is pending', () => {
    paymentApi.usePayBooking.mockReturnValue({
      isPending: true,
      mutateAsync: vi.fn(),
    });

    renderPaymentStep();

    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toBeDisabled();
    }
    expect(screen.getByLabelText(/Chế độ mô phỏng cổng thanh toán/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: /Hủy phiên & chọn lại/i })).toBeDisabled();
  });
});
