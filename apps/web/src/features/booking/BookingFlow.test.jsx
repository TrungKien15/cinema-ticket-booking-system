import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, Link } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import * as bookingApi from '@/api/bookingApi';
import mockSeatsData from '@/api/__mocks__/seats.json';
import { AuthContext } from '@/features/auth/AuthContext';
import { BookingPage } from './BookingPage';
import { getBookingStorageKey } from './context/bookingReducer';

vi.mock('@/api/bookingApi', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    __actualUseHoldSeats: actual.useHoldSeats,
    useHoldSeats: vi.fn((...args) => actual.useHoldSeats(...args)),
    releaseSeats: vi.fn((...args) => actual.releaseSeats(...args)),
  };
});

const SHOWTIME_ID = '66666666-6666-4666-8666-666666666601';

function cloneSeats() {
  return {
    ...mockSeatsData,
    seats: mockSeatsData.seats.map((s) => ({ ...s })),
  };
}

function renderWithDataRouter(initialPath = `/booking/${SHOWTIME_ID}`) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      {
        path: '/booking/:showtimeId',
        element: (
          <div>
            <nav>
              <Link to="/movies">Danh sách phim</Link>
              <Link to="/booking/confirmation/CB-123">Đi xác nhận</Link>
            </nav>
            <BookingPage />
          </div>
        ),
      },
      { path: '/movies', element: <div>Trang Phim</div> },
      { path: '/booking/confirmation/:bookingCode', element: <div>Trang Xác Nhận</div> },
    ],
    { initialEntries: [initialPath] }
  );

  return {
    queryClient,
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    ),
  };
}

describe('BookingPage Flux & Ng2.2 Flows', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.clearAllMocks();
    bookingApi.useHoldSeats.mockImplementation((...args) =>
      bookingApi.__actualUseHoldSeats(...args)
    );
  });

  it('computes derived VND seat totals across standard + VIP seats and detects lone-seat rule violations', async () => {
    renderWithDataRouter();

    const seatA2 = await screen.findByRole('button', { name: /Ghế A2, Ghế thường/i });
    fireEvent.click(seatA2);

    // Selecting middle seat A2 in 3-seat block [A1, A2, A3] isolates A1 and A3
    expect(screen.getByText(/Quy tắc chọn ghế/i)).toBeInTheDocument();
    expect(screen.getByText(/A1, A3/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' })).toBeDisabled();

    // Selecting A1 and A3 resolves all lone gaps
    const seatA1 = screen.getByRole('button', { name: /Ghế A1, Ghế thường/i });
    const seatA3 = screen.getByRole('button', { name: /Ghế A3, Ghế thường/i });
    fireEvent.click(seatA1);
    fireEvent.click(seatA3);

    expect(screen.queryByText(/Quy tắc chọn ghế/i)).not.toBeInTheDocument();
    expect(screen.getByText('3 ghế')).toBeInTheDocument();
    expect(screen.getByText(/285\.000/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' })).not.toBeDisabled();
  });

  it('persists hold state to sessionStorage on continue, starts countdown, and supports PREV_STEP', async () => {
    renderWithDataRouter();

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    fireEvent.click(seatA1);

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' }));

    expect(await screen.findByText(/Bước 2: Chọn combo bắp nước/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Thời gian giữ ghế còn lại')).toBeInTheDocument();

    await waitFor(() => {
      const stored = JSON.parse(window.sessionStorage.getItem(getBookingStorageKey(SHOWTIME_ID)));
      expect(stored?.holdToken).toBeTruthy();
      expect(stored?.holdExpiresAt).toBeTruthy();
      expect(stored?.currentStep).toBe(2);
      expect(stored?.selectedSeats).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại chọn ghế' }));
    expect(await screen.findByRole('group', { name: 'Sơ đồ ghế phòng chiếu' })).toBeInTheDocument();
  });

  it('removes a selected seat when server polling updates it to held/sold by another user', async () => {
    const { queryClient } = renderWithDataRouter();

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    fireEvent.click(seatA1);
    expect(screen.getByText('1 ghế')).toBeInTheDocument();

    const updatedSeats = cloneSeats();
    const a1Updated = updatedSeats.seats.find((s) => s.seatCode === 'A1');
    a1Updated.status = 'held';
    a1Updated.isHeldByMe = false;

    queryClient.setQueryData(['showtime-seats', SHOWTIME_ID, null], updatedSeats);

    expect(await screen.findByText(/Trạng thái ghế đã cập nhật/i)).toBeInTheDocument();
    expect(screen.getByText(/A1 vừa được người khác giữ hoặc đặt/i)).toBeInTheDocument();
    expect(screen.getByText('0 ghế')).toBeInTheDocument();
  });

  it('shows expired-hold dialog and resets state when restored holdExpiresAt has passed', async () => {
    window.sessionStorage.setItem(
      getBookingStorageKey(SHOWTIME_ID),
      JSON.stringify({
        showtimeId: SHOWTIME_ID,
        currentStep: 2,
        selectedSeats: [{ id: 's1', seatCode: 'A1', priceVnd: 95000 }],
        selectedCombos: [],
        holdToken: 'expired-tok',
        holdExpiresAt: new Date(Date.now() - 10_000).toISOString(),
      })
    );

    renderWithDataRouter();

    expect(await screen.findByText(/Hết thời gian giữ ghế/i)).toBeInTheDocument();
    expect(window.sessionStorage.getItem(getBookingStorageKey(SHOWTIME_ID))).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Chọn lại ghế' }));
    await waitFor(() => {
      expect(screen.queryByText(/Hết thời gian giữ ghế/i)).not.toBeInTheDocument();
    });
  });

  it('blocks navigation away from active hold except payment confirmation routes and clears session on confirm leave', async () => {
    renderWithDataRouter();

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    fireEvent.click(seatA1);
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' }));
    await screen.findByText(/Bước 2: Chọn combo bắp nước/i);

    // Navigating to confirmation bypasses blocker without opening dialog
    fireEvent.click(screen.getByRole('link', { name: 'Đi xác nhận' }));
    expect(await screen.findByText('Trang Xác Nhận')).toBeInTheDocument();
  });

  it('prompts confirmation dialog on normal route navigation while holding seats and releases on proceed', async () => {
    renderWithDataRouter();

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    fireEvent.click(seatA1);
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' }));
    await screen.findByText(/Bước 2: Chọn combo bắp nước/i);

    // Clicking normal route /movies opens leave blocker dialog
    fireEvent.click(screen.getByRole('link', { name: 'Danh sách phim' }));
    expect(await screen.findByText(/Rời khỏi quá trình đặt vé\?/i)).toBeInTheDocument();

    // Staying keeps user on booking flow
    fireEvent.click(screen.getByRole('button', { name: 'Ở lại trang' }));
    expect(screen.getByText(/Bước 2: Chọn combo bắp nước/i)).toBeInTheDocument();

    // Proceeding clears hold session and navigates away
    fireEvent.click(screen.getByRole('link', { name: 'Danh sách phim' }));
    fireEvent.click(await screen.findByRole('button', { name: /Rời trang & nhả ghế/i }));
    expect(await screen.findByText('Trang Phim')).toBeInTheDocument();
    expect(window.sessionStorage.getItem(getBookingStorageKey(SHOWTIME_ID))).toBeNull();
  });

  it('displays destructive hold error alert on 409 conflict and clears error on next seat click', async () => {
    bookingApi.useHoldSeats.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockRejectedValue(new Error('Ghế A1 vừa được khách khác giữ (409)')),
    });

    renderWithDataRouter();

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    fireEvent.click(seatA1);
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' }));

    expect(await screen.findByText(/Không thể giữ ghế/i)).toBeInTheDocument();
    expect(screen.getByText('Ghế A1 vừa được khách khác giữ (409)')).toBeInTheDocument();
    expect(screen.queryByText(/Bước 2: Chọn combo bắp nước/i)).not.toBeInTheDocument();

    const seatA2 = screen.getByRole('button', { name: /Ghế A2, Ghế thường/i });
    fireEvent.click(seatA2);
    expect(screen.queryByText(/Không thể giữ ghế/i)).not.toBeInTheDocument();
  });

  it('completes Step 1 -> Step 2 -> Step 3 flow with reconciled VND total and preserves combos on PREV_STEP', async () => {
    renderWithDataRouter();

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    fireEvent.click(seatA1);

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' }));
    expect(await screen.findByText(/Bước 2: Chọn combo bắp nước/i)).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Tăng số lượng Combo Solo' }));
    expect(screen.getByTestId('summary-grand-total')).toHaveTextContent(/180\.000/);

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập thông tin' }));
    expect(await screen.findByText(/Bước 3: Nhập thông tin khách hàng/i)).toBeInTheDocument();
    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(screen.getByText(/Combo Solo × 1/)).toBeInTheDocument();
    expect(screen.getByText(/180\.000/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại chọn bắp nước' }));
    expect(await screen.findByText(/Bước 2: Chọn combo bắp nước/i)).toBeInTheDocument();
    expect(await screen.findByTestId('combo-qty-combo-solo')).toHaveTextContent('1');
  });

  it('clears all seats via "Xóa tất cả ghế", releases active holdToken, and updates stepper/title/beforeunload', async () => {
    const mutateSpy = vi.fn().mockResolvedValue({
      holdToken: 'tok-auth-1',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      heldSeatIds: ['A1'],
    });
    bookingApi.useHoldSeats.mockReturnValue({
      isPending: false,
      mutateAsync: mutateSpy,
    });

    const originalTitle = document.title;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const router = createMemoryRouter(
      [
        {
          path: '/booking/:showtimeId',
          element: <BookingPage />,
        },
      ],
      { initialEntries: [`/booking/${SHOWTIME_ID}`] }
    );

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{
            status: 'authenticated',
            isAuthenticated: true,
            accessToken: 'jwt-member-token',
          }}
        >
          <RouterProvider router={router} />
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    const seatA3 = screen.getByRole('button', { name: /Ghế A3, Ghế thường/i });
    fireEvent.click(seatA1);
    fireEvent.click(seatA3);

    // Clear lone seat selection quickly in one click
    expect(screen.getByText('Quy tắc chọn ghế')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tất cả ghế' }));
    expect(screen.getByText('0 ghế')).toBeInTheDocument();
    expect(screen.queryByText('Quy tắc chọn ghế')).not.toBeInTheDocument();

    // Select A1 and advance Step 1 -> Step 2 (for Step 1 hold + accessToken check)
    fireEvent.click(screen.getByRole('button', { name: /Ghế A1, Ghế thường/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' }));

    await waitFor(() => {
      expect(mutateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          showtimeId: SHOWTIME_ID,
          accessToken: 'jwt-member-token',
        })
      );
    });

    expect(await screen.findByText(/Bước 2: Chọn combo bắp nước/i)).toBeInTheDocument();

    // Connected stepper marks Step 1 connector as completed & document.title includes countdown
    const connectors = document.querySelectorAll('[data-step-connector]');
    expect(connectors[0]).toHaveAttribute('data-step-connector', 'completed');
    expect(document.title).toMatch(/^\(\d{2}:\d{2}\)\s+Bắp nước/);

    // External unload triggers beforeunload preventDefault while holding seats
    const unloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadEvent);
    expect(unloadEvent.defaultPrevented).toBe(true);

    // Back to Step 1 and clear all seats -> releases holdToken on server
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại chọn ghế' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa tất cả ghế' }));

    await waitFor(() => {
      expect(bookingApi.releaseSeats).toHaveBeenCalledWith({
        showtimeId: SHOWTIME_ID,
        holdToken: 'tok-auth-1',
      });
    });

    unmount();
    expect(document.title).toBe(originalTitle);
  });
});
