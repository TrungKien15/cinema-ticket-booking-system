import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as comboApi from '@/api/comboApi';
import { BookingProvider } from '../context/BookingProvider';
import { useBooking } from '../context/bookingContext';
import { getBookingStorageKey } from '../context/bookingReducer';
import { ComboSelectionStep } from './ComboSelectionStep';

vi.mock('@/api/comboApi', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useCombos: vi.fn((...args) => actual.useCombos(...args)),
  };
});

const SHOWTIME_ID = 'showtime-combo-test';

function seedStep2Session(extra = {}) {
  window.sessionStorage.setItem(
    getBookingStorageKey(SHOWTIME_ID),
    JSON.stringify({
      showtimeId: SHOWTIME_ID,
      currentStep: 2,
      selectedSeats: [
        { id: 'seat-a1', rowLabel: 'A', seatNumber: 1, seatCode: 'A1', seatType: 'standard', priceVnd: 95000 },
      ],
      selectedCombos: [],
      holdToken: 'hold-combo-tok',
      holdExpiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      ...extra,
    })
  );
}

function StepProbe() {
  const { state } = useBooking();
  return <div data-testid="probe-step">{state.currentStep}</div>;
}

function renderComboStep() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <BookingProvider showtimeId={SHOWTIME_ID}>
        <StepProbe />
        <ComboSelectionStep />
      </BookingProvider>
    </QueryClientProvider>
  );
}

describe('ComboSelectionStep Component (Ng2.3)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    seedStep2Session();
    vi.clearAllMocks();
  });

  it('renders combo items with descriptions, badges, and formatted VND unit prices', async () => {
    renderComboStep();

    expect(await screen.findByText('Combo Solo')).toBeInTheDocument();
    expect(screen.getByText('Combo Đôi Ngọt Ngào')).toBeInTheDocument();
    expect(screen.getByText('Phổ biến')).toBeInTheDocument();
    expect(screen.getByText(/85\.000/)).toBeInTheDocument();
    expect(screen.getByText(/135\.000/)).toBeInTheDocument();
    expect(screen.getByTestId('summary-seat-total')).toHaveTextContent(/95\.000/);
  });

  it('increments combo quantity, shows item subtotal, and adds combo total to seat total', async () => {
    renderComboStep();

    const incSolo = await screen.findByRole('button', { name: 'Tăng số lượng Combo Solo' });
    fireEvent.click(incSolo);

    expect(screen.getByTestId('combo-qty-combo-solo')).toHaveTextContent('1');
    expect(screen.getByTestId('combo-subtotal-combo-solo')).toHaveTextContent(/85\.000/);
    expect(screen.getByTestId('summary-combo-total')).toHaveTextContent(/85\.000/);
    expect(screen.getByTestId('summary-grand-total')).toHaveTextContent(/180\.000/);
  });

  it('decrements quantity back to zero, disables minus button, and removes item from summary', async () => {
    renderComboStep();

    const incSolo = await screen.findByRole('button', { name: 'Tăng số lượng Combo Solo' });
    const decSolo = screen.getByRole('button', { name: 'Giảm số lượng Combo Solo' });
    expect(decSolo).toBeDisabled();

    fireEvent.click(incSolo);
    expect(decSolo).not.toBeDisabled();

    fireEvent.click(decSolo);
    expect(decSolo).toBeDisabled();
    expect(screen.getByTestId('combo-qty-combo-solo')).toHaveTextContent('0');
    expect(screen.getByTestId('summary-combo-total')).toHaveTextContent(/^0/);
    expect(screen.getByTestId('summary-grand-total')).toHaveTextContent(/95\.000/);
    expect(screen.getByText(/Chưa chọn combo/i)).toBeInTheDocument();
  });

  it('calculates combined totals accurately across multiple different combos', async () => {
    renderComboStep();

    fireEvent.click(await screen.findByRole('button', { name: 'Tăng số lượng Combo Solo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng Combo Đôi Ngọt Ngào' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng Nước Ngọt Lớn (Coca / Sprite)' }));

    // 85.000 + 135.000 + 45.000 = 265.000 combos; + 95.000 seat = 360.000 grand total
    expect(screen.getByTestId('summary-combo-total')).toHaveTextContent(/265\.000/);
    expect(screen.getByTestId('summary-grand-total')).toHaveTextContent(/360\.000/);
  });

  it('enforces maxQuantity of 10 per combo item and disables increment button at cap', async () => {
    renderComboStep();

    const incDrink = await screen.findByRole('button', {
      name: 'Tăng số lượng Nước Ngọt Lớn (Coca / Sprite)',
    });
    for (let i = 0; i < 12; i += 1) {
      fireEvent.click(incDrink);
    }

    expect(screen.getByTestId('combo-qty-combo-drink-large')).toHaveTextContent('10');
    expect(incDrink).toBeDisabled();
    expect(screen.getByTestId('summary-combo-total')).toHaveTextContent(/450\.000/);
  });

  it('clears all selected combos via "Xóa tất cả combo" while preserving held seats', async () => {
    renderComboStep();

    fireEvent.click(await screen.findByRole('button', { name: 'Tăng số lượng Combo Solo' }));
    expect(screen.getByTestId('summary-combo-total')).toHaveTextContent(/85\.000/);

    fireEvent.click(screen.getByRole('button', { name: /Xóa tất cả combo/i }));

    expect(screen.getByTestId('combo-qty-combo-solo')).toHaveTextContent('0');
    expect(screen.getByTestId('summary-combo-total')).toHaveTextContent(/^0/);
    expect(screen.getByTestId('summary-seat-total')).toHaveTextContent(/95\.000/);
    expect(screen.getByTestId('summary-grand-total')).toHaveTextContent(/95\.000/);
  });

  it('persists selected combos in sessionStorage and restores quantities on remount', async () => {
    const { unmount } = renderComboStep();

    fireEvent.click(await screen.findByRole('button', { name: 'Tăng số lượng Combo Gia Đình' }));
    const saved = JSON.parse(window.sessionStorage.getItem(getBookingStorageKey(SHOWTIME_ID)));
    expect(saved.selectedCombos).toHaveLength(1);
    expect(saved.selectedCombos[0]).toMatchObject({ id: 'combo-family', quantity: 1 });

    unmount();
    renderComboStep();

    expect(await screen.findByTestId('combo-qty-combo-family')).toHaveTextContent('1');
    expect(screen.getByTestId('summary-grand-total')).toHaveTextContent(/340\.000/);
  });

  it('allows skipping combos to continue to step 3 and navigating back to step 1', async () => {
    renderComboStep();
    await screen.findByText('Combo Solo');

    expect(screen.getByTestId('probe-step')).toHaveTextContent('2');

    // Can proceed without choosing any combo
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập thông tin' }));
    expect(screen.getByTestId('probe-step')).toHaveTextContent('3');

    // Going back to step 1
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại chọn ghế' }));
    expect(screen.getByTestId('probe-step')).toHaveTextContent('2');
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại chọn ghế' }));
    expect(screen.getByTestId('probe-step')).toHaveTextContent('1');
  });

  it('renders error alert and calls refetch when loading combos fails', async () => {
    const refetchMock = vi.fn();
    comboApi.useCombos.mockReturnValueOnce({
      data: [],
      isLoading: false,
      isError: true,
      error: new Error('Lỗi kết nối máy chủ'),
      refetch: refetchMock,
    });

    renderComboStep();

    expect(screen.getByText(/Không thể tải danh sách combo bắp nước/i)).toBeInTheDocument();
    expect(screen.getByText('Lỗi kết nối máy chủ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetchMock).toHaveBeenCalledTimes(1);
  });
});
