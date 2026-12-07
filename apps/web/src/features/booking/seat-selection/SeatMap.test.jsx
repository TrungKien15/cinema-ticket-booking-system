import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import mockSeatsData from '@/api/__mocks__/seats.json';
import { BookingPage } from '../BookingPage';
import { SeatMap } from './SeatMap';

describe('SeatMap Component (Ng2.1)', () => {
  const sampleSeats = mockSeatsData.seats;

  it('renders screen indicator, seat matrix, and legend', () => {
    render(<SeatMap seats={sampleSeats} roomName="Phòng Chiếu 01" />);

    expect(screen.getByText(/Màn hình • Phòng Chiếu 01/i)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Sơ đồ ghế phòng chiếu' })).toBeInTheDocument();
    expect(screen.getByText('Ghế thường')).toBeInTheDocument();
    expect(screen.getByText('Ghế VIP')).toBeInTheDocument();
    expect(screen.getByText('Ghế đôi')).toBeInTheDocument();
    expect(screen.getByText('Đang chọn')).toBeInTheDocument();
    expect(screen.getByText('Đang giữ')).toBeInTheDocument();
    expect(screen.getByText('Đã bán')).toBeInTheDocument();
  });

  it('renders distinct colors and attributes for standard, VIP, and couple seats', () => {
    render(<SeatMap seats={sampleSeats} />);

    const standardSeat = screen.getByRole('button', { name: /Ghế A1, Ghế thường/i });
    const vipSeat = screen.getByRole('button', { name: /Ghế E1, Ghế VIP/i });
    const coupleSeat = screen.getByRole('button', { name: /Ghế G1, Ghế đôi/i });

    expect(standardSeat).toHaveAttribute('data-seat-type', 'standard');
    expect(standardSeat.className).toContain('bg-slate-200');

    expect(vipSeat).toHaveAttribute('data-seat-type', 'vip');
    expect(vipSeat.className).toContain('bg-amber-200');

    expect(coupleSeat).toHaveAttribute('data-seat-type', 'couple');
    expect(coupleSeat.className).toContain('bg-pink-200');
  });

  it('calls onToggleSeat on available seat click and highlights selected seats', () => {
    const onToggleSeat = vi.fn();
    const targetSeat = sampleSeats.find((s) => s.seatCode === 'A1');

    const { rerender } = render(
      <SeatMap seats={sampleSeats} selectedSeatIds={[]} onToggleSeat={onToggleSeat} />
    );

    const seatBtn = screen.getByRole('button', { name: /Ghế A1, Ghế thường/i });
    expect(seatBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(seatBtn);
    expect(onToggleSeat).toHaveBeenCalledWith(targetSeat);

    rerender(
      <SeatMap seats={sampleSeats} selectedSeatIds={[targetSeat.id]} onToggleSeat={onToggleSeat} />
    );

    const selectedBtn = screen.getByRole('button', { name: /Ghế A1, Ghế thường.*đang chọn/i });
    expect(selectedBtn).toHaveAttribute('aria-pressed', 'true');
    expect(selectedBtn).toHaveAttribute('data-seat-status', 'selected');
    expect(selectedBtn.className).toContain('bg-indigo-600');
  });

  it('disables sold and held-by-other seats and does not call onToggleSeat', () => {
    const onToggleSeat = vi.fn();
    render(<SeatMap seats={sampleSeats} onToggleSeat={onToggleSeat} />);

    const soldSeat = screen.getByRole('button', { name: /Ghế D5,.*đã bán/i });
    const heldSeat = screen.getByRole('button', { name: /Ghế E5,.*đang được giữ/i });

    expect(soldSeat).toBeDisabled();
    expect(heldSeat).toBeDisabled();
    expect(heldSeat.className).toContain('bg-orange-600');

    fireEvent.click(soldSeat);
    fireEvent.click(heldSeat);
    expect(onToggleSeat).not.toHaveBeenCalled();
  });

  it('allows clicking a held seat when isHeldByMe is true', () => {
    const onToggleSeat = vi.fn();
    const myHeldSeats = [
      {
        id: 'seat-my-hold',
        rowLabel: 'E',
        seatNumber: 5,
        seatCode: 'E5',
        seatType: 'vip',
        blockIndex: 1,
        status: 'held',
        isHeldByMe: true,
        priceVnd: 120000,
      },
    ];

    render(
      <SeatMap
        seats={myHeldSeats}
        selectedSeatIds={['seat-my-hold']}
        onToggleSeat={onToggleSeat}
      />
    );

    const btn = screen.getByRole('button', { name: /Ghế E5, Ghế VIP/i });
    expect(btn).not.toBeDisabled();
    fireEvent.click(btn);
    expect(onToggleSeat).toHaveBeenCalledWith(myHeldSeats[0]);
  });

  it('renders loading skeletons and empty state properly', () => {
    const { container, rerender } = render(<SeatMap seats={[]} isLoading />);
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);

    rerender(<SeatMap seats={[]} isLoading={false} />);
    expect(screen.getByText(/Chưa có dữ liệu sơ đồ ghế/i)).toBeInTheDocument();
  });

  it('integrates with BookingPage to select seats and display total VND', async () => {
    const testQueryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={testQueryClient}>
        <MemoryRouter initialEntries={['/booking/66666666-6666-4666-8666-666666666601']}>
          <Routes>
            <Route path="/booking/:showtimeId" element={<BookingPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(
      await screen.findByRole('heading', { name: /Địa Đạo: Mặt Trời Trong Bóng Tối/i })
    ).toBeInTheDocument();

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    fireEvent.click(seatA1);

    expect(screen.getAllByText('A1')).toHaveLength(2);
    expect(screen.getByText(/95\.000/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' })).not.toBeDisabled();
  });
});
