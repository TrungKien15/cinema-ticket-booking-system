import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as bookingApi from '@/api/bookingApi';
import { ApiError } from '@/api/client';
import { AuthContext } from '@/features/auth/AuthContext';
import { BookingProvider } from '../context/BookingProvider';
import { useBooking } from '../context/bookingContext';
import { getBookingStorageKey } from '../context/bookingReducer';
import { CheckoutStep } from './CheckoutStep';

vi.mock('@/api/bookingApi', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    __actualUseCreateBooking: actual.useCreateBooking,
    __actualGetCurrentUserProfile: actual.getCurrentUserProfile,
    useCreateBooking: vi.fn((...args) => actual.useCreateBooking(...args)),
    getCurrentUserProfile: vi.fn((...args) => actual.getCurrentUserProfile(...args)),
  };
});

const SHOWTIME_ID = 'showtime-checkout-test';

function seedStep3Session(extra = {}) {
  window.sessionStorage.setItem(
    getBookingStorageKey(SHOWTIME_ID),
    JSON.stringify({
      showtimeId: SHOWTIME_ID,
      currentStep: 3,
      selectedSeats: [
        { id: 'seat-a1', rowLabel: 'A', seatNumber: 1, seatCode: 'A1', seatType: 'standard', priceVnd: 95000 },
      ],
      selectedCombos: [
        { id: 'combo-solo', name: 'Combo Solo', unitPriceVnd: 85000, quantity: 1 },
      ],
      holdToken: 'hold-tok-checkout',
      holdExpiresAt: new Date(Date.now() + 8 * 60_000).toISOString(),
      ...extra,
    })
  );
}

function StepProbe() {
  const { state } = useBooking();
  return (
    <div>
      <span data-testid="probe-step">{state.currentStep}</span>
      <span data-testid="probe-booking-code">{state.bookingCode ?? ''}</span>
    </div>
  );
}

function renderCheckoutStep({ authValue = null, onHoldExpired = vi.fn() } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const tree = (
    <QueryClientProvider client={queryClient}>
      <BookingProvider showtimeId={SHOWTIME_ID}>
        <StepProbe />
        <CheckoutStep onHoldExpired={onHoldExpired} />
      </BookingProvider>
    </QueryClientProvider>
  );

  return {
    onHoldExpired,
    ...render(
      authValue ? (
        <AuthContext.Provider value={authValue}>{tree}</AuthContext.Provider>
      ) : (
        tree
      )
    ),
  };
}

describe('CheckoutStep Component (Ng3.1)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    seedStep3Session();
    vi.clearAllMocks();
    bookingApi.useCreateBooking.mockImplementation((...args) =>
      bookingApi.__actualUseCreateBooking(...args)
    );
    bookingApi.getCurrentUserProfile.mockImplementation((...args) =>
      bookingApi.__actualGetCurrentUserProfile(...args)
    );
  });

  it('renders guest checkout form, accessible labels, and sticky order summary in VND', () => {
    renderCheckoutStep();

    expect(screen.getByText('Bước 3: Nhập thông tin khách hàng')).toBeInTheDocument();
    expect(screen.getByText('Khách vãng lai (Guest checkout)')).toBeInTheDocument();
    expect(screen.getByLabelText(/Họ và tên/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email nhận vé/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Số điện thoại/i)).toBeInTheDocument();
    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(screen.getByText('Combo Solo × 1')).toBeInTheDocument();
    expect(screen.getByTestId('checkout-grand-total')).toHaveTextContent(/180\.000/);
  });

  it('blocks submit when required fields are empty and shows WCAG AA inline errors', async () => {
    renderCheckoutStep();

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    expect(await screen.findByText('Họ tên phải có ít nhất 2 ký tự')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập email để nhận vé điện tử')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập số điện thoại')).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Họ và tên/i);
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput).toHaveAttribute('aria-describedby', 'checkout-fullName-error');
    expect(screen.getByTestId('probe-step')).toHaveTextContent('3');
  });

  it('validates invalid email and Vietnamese phone number formats on submit', async () => {
    renderCheckoutStep();

    fireEvent.input(screen.getByLabelText(/Họ và tên/i), { target: { value: 'Nguyễn Công Nguyên' } });
    fireEvent.input(screen.getByLabelText(/Email nhận vé/i), { target: { value: 'sai-dinh-dang' } });
    fireEvent.input(screen.getByLabelText(/Số điện thoại/i), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    expect(await screen.findByText('Email không hợp lệ')).toBeInTheDocument();
    expect(
      screen.getByText('Số điện thoại không hợp lệ (VD: 0912345678)')
    ).toBeInTheDocument();

    fireEvent.input(screen.getByLabelText(/Email nhận vé/i), { target: { value: 'nguyen@example.com' } });
    fireEvent.input(screen.getByLabelText(/Số điện thoại/i), { target: { value: '+84912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    await waitFor(() => {
      expect(screen.getByTestId('probe-step')).toHaveTextContent('4');
    });
  });

  it('requires acceptTerms checkbox confirmation before submitting', async () => {
    renderCheckoutStep();

    fireEvent.input(screen.getByLabelText(/Họ và tên/i), { target: { value: 'Trần Minh Khang' } });
    fireEvent.input(screen.getByLabelText(/Email nhận vé/i), { target: { value: 'khang@example.com' } });
    fireEvent.input(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0912345678' } });

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox); // uncheck
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    expect(
      await screen.findByText('Vui lòng xác nhận thông tin đặt vé chính xác')
    ).toBeInTheDocument();
    expect(screen.getByTestId('probe-step')).toHaveTextContent('3');
  });

  it('submits valid Guest checkout form, persists customerInfo and bookingCode to sessionStorage, and advances to Step 4', async () => {
    renderCheckoutStep();

    fireEvent.input(screen.getByLabelText(/Họ và tên/i), { target: { value: 'Nguyễn Công Nguyên' } });
    fireEvent.input(screen.getByLabelText(/Email nhận vé/i), { target: { value: 'nguyen@example.com' } });
    fireEvent.input(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    await waitFor(() => {
      expect(screen.getByTestId('probe-step')).toHaveTextContent('4');
    });

    const saved = JSON.parse(window.sessionStorage.getItem(getBookingStorageKey(SHOWTIME_ID)));
    expect(saved.customerInfo).toEqual({
      fullName: 'Nguyễn Công Nguyên',
      email: 'nguyen@example.com',
      phoneNumber: '0912345678',
      isGuest: true,
    });
    expect(saved.bookingCode).toBeTruthy();
  });

  it('restores previously entered customerInfo from sessionStorage on remount', () => {
    seedStep3Session({
      customerInfo: {
        fullName: 'Lê Hoàng Nhật',
        email: 'nhat@example.com',
        phoneNumber: '0987654321',
        isGuest: true,
      },
    });

    renderCheckoutStep();

    expect(screen.getByLabelText(/Họ và tên/i)).toHaveValue('Lê Hoàng Nhật');
    expect(screen.getByLabelText(/Email nhận vé/i)).toHaveValue('nhat@example.com');
    expect(screen.getByLabelText(/Số điện thoại/i)).toHaveValue('0987654321');
  });

  it('pre-fills member info when AuthContext is authenticated and /auth/me resolves', async () => {
    bookingApi.getCurrentUserProfile.mockResolvedValue({
      id: 'user-1',
      fullName: 'Nguyễn Trung Kiên',
      email: 'kien@cinema.vn',
      phoneNumber: '0901234567',
    });

    renderCheckoutStep({
      authValue: {
        status: 'authenticated',
        isAuthenticated: true,
        accessToken: 'jwt-valid-token',
      },
    });

    expect(await screen.findByText('Thành viên')).toBeInTheDocument();
    expect(screen.getByLabelText(/Họ và tên/i)).toHaveValue('Nguyễn Trung Kiên');
    expect(screen.getByLabelText(/Email nhận vé/i)).toHaveValue('kien@cinema.vn');
    expect(screen.getByLabelText(/Số điện thoại/i)).toHaveValue('0901234567');
  });

  it('falls back smoothly to Guest checkout without losing held seats when member profile fails', async () => {
    bookingApi.getCurrentUserProfile.mockResolvedValue(null);

    renderCheckoutStep({
      authValue: {
        status: 'authenticated',
        isAuthenticated: true,
        accessToken: 'expired-token',
      },
    });

    await waitFor(() => {
      expect(bookingApi.getCurrentUserProfile).toHaveBeenCalledWith('expired-token');
    });

    expect(screen.getByText('Khách vãng lai (Guest checkout)')).toBeInTheDocument();
    expect(screen.getByText('A1')).toBeInTheDocument();
  });

  it('displays server error alert and field error details when createBooking rejects', async () => {
    bookingApi.useCreateBooking.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockRejectedValue(
        new ApiError('Thông tin đặt vé không hợp lệ', 422, 'VALIDATION_ERROR', [
          { field: 'customerEmail', message: 'Email đã bị khóa đặt vé' },
        ])
      ),
    });

    renderCheckoutStep();

    fireEvent.input(screen.getByLabelText(/Họ và tên/i), { target: { value: 'Nguyễn Công Nguyên' } });
    fireEvent.input(screen.getByLabelText(/Email nhận vé/i), { target: { value: 'nguyen@example.com' } });
    fireEvent.input(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    expect(await screen.findByText(/Không thể xác nhận thông tin đặt vé/i)).toBeInTheDocument();
    expect(screen.getByText('Email đã bị khóa đặt vé')).toBeInTheDocument();
    expect(screen.getByTestId('probe-step')).toHaveTextContent('3');
  });

  it('triggers onHoldExpired when backend rejects with 410/HOLD_EXPIRED and supports PREV_STEP back to combos', async () => {
    const onHoldExpired = vi.fn();
    bookingApi.useCreateBooking.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockRejectedValue(
        new ApiError('Phiên giữ ghế đã hết hạn', 410, 'HOLD_EXPIRED')
      ),
    });

    renderCheckoutStep({ onHoldExpired });

    fireEvent.input(screen.getByLabelText(/Họ và tên/i), { target: { value: 'Nguyễn Công Nguyên' } });
    fireEvent.input(screen.getByLabelText(/Email nhận vé/i), { target: { value: 'nguyen@example.com' } });
    fireEvent.input(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0912345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    await waitFor(() => {
      expect(onHoldExpired).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại chọn bắp nước' }));
    expect(screen.getByTestId('probe-step')).toHaveTextContent('2');
  });
});
