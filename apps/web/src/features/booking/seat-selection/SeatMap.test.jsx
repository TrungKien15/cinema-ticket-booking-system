import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import mockSeatsData from '@/api/__mocks__/seats.json';
import { BookingPage } from '../BookingPage';
import { SeatMap } from './SeatMap';

describe('SeatMap Component (Ng2.1 & Ng2.4)', () => {
  const sampleSeats = mockSeatsData.seats;

  beforeEach(() => {
    window.sessionStorage.clear();
  });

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

  it('toggles VIP and Couple seat colors cleanly on click and deselect', () => {
    function ControlledSeatMap() {
      const [selectedIds, setSelectedIds] = useState([]);
      const handleToggle = (seat) => {
        setSelectedIds((prev) =>
          prev.includes(seat.id) ? prev.filter((id) => id !== seat.id) : [...prev, seat.id]
        );
      };
      return <SeatMap seats={sampleSeats} selectedSeatIds={selectedIds} onToggleSeat={handleToggle} />;
    }

    render(<ControlledSeatMap />);

    const vipSeat = screen.getByRole('button', { name: /Ghế E1, Ghế VIP/i });
    expect(vipSeat.className).toContain('bg-amber-200');
    fireEvent.click(vipSeat);
    expect(vipSeat).toHaveAttribute('aria-pressed', 'true');
    expect(vipSeat).toHaveAttribute('data-seat-status', 'selected');
    expect(vipSeat.className).toContain('bg-indigo-600');
    expect(vipSeat.className).not.toContain('bg-amber-200');

    fireEvent.click(vipSeat);
    expect(vipSeat).toHaveAttribute('aria-pressed', 'false');
    expect(vipSeat).toHaveAttribute('data-seat-status', 'available');
    expect(vipSeat.className).toContain('bg-amber-200');

    const coupleSeat = screen.getByRole('button', { name: /Ghế G1, Ghế đôi/i });
    expect(coupleSeat.className).toContain('bg-pink-200');
    expect(coupleSeat.className).toContain('w-[4.75rem]');
    fireEvent.click(coupleSeat);
    expect(coupleSeat).toHaveAttribute('aria-pressed', 'true');
    expect(coupleSeat).toHaveAttribute('data-seat-status', 'selected');
    expect(coupleSeat.className).toContain('bg-indigo-600');
    expect(coupleSeat.className).toContain('w-[4.75rem]');

    fireEvent.click(coupleSeat);
    expect(coupleSeat).toHaveAttribute('aria-pressed', 'false');
    expect(coupleSeat.className).toContain('bg-pink-200');
  });

  it('renders mixed selected seat types and non-color icons for accessibility', () => {
    const a1 = sampleSeats.find((s) => s.seatCode === 'A1');
    const e1 = sampleSeats.find((s) => s.seatCode === 'E1');
    const g1 = sampleSeats.find((s) => s.seatCode === 'G1');

    render(<SeatMap seats={sampleSeats} selectedSeatIds={[a1.id, e1.id, g1.id]} />);

    for (const code of ['A1', 'E1', 'G1']) {
      const btn = screen.getByRole('button', { name: new RegExp(`Ghế ${code},`) });
      expect(btn).toHaveAttribute('data-seat-status', 'selected');
      expect(btn.className).toContain('bg-indigo-600');
      expect(btn.querySelector('svg')).toBeInTheDocument();
    }

    const soldSeat = screen.getByRole('button', { name: /Ghế D5,.*đã bán/i });
    expect(soldSeat).toBeDisabled();
    expect(soldSeat).toHaveAttribute('data-seat-status', 'sold');
    expect(soldSeat.className).toContain('bg-slate-700');
    expect(soldSeat.querySelector('svg')).toBeInTheDocument();
    expect(soldSeat).not.toHaveTextContent('D5');

    const heldSeat = screen.getByRole('button', { name: /Ghế E5,.*đang được giữ/i });
    expect(heldSeat).toBeDisabled();
    expect(heldSeat).toHaveAttribute('data-seat-status', 'held');
    expect(heldSeat.className).toContain('bg-orange-600');
    expect(heldSeat.querySelector('svg')).toBeInTheDocument();
    expect(heldSeat).not.toHaveTextContent('E5');
  });

  it('sorts rows alphabetically, sorts seat numbers ascending, and marks aisles between blocks', () => {
    const unsortedSeats = [
      { id: 'c2', rowLabel: 'C', seatNumber: 2, seatCode: 'C2', seatType: 'standard', blockIndex: 0, status: 'available', priceVnd: 95000 },
      { id: 'a4', rowLabel: 'A', seatNumber: 4, seatCode: 'A4', seatType: 'standard', blockIndex: 1, status: 'available', priceVnd: 95000 },
      { id: 'a1', rowLabel: 'A', seatNumber: 1, seatCode: 'A1', seatType: 'standard', blockIndex: 0, status: 'available', priceVnd: 95000 },
      { id: 'b1', rowLabel: 'B', seatNumber: 1, seatCode: 'B1', seatType: 'standard', blockIndex: 0, status: 'available', priceVnd: 95000 },
      { id: 'a2', rowLabel: 'A', seatNumber: 2, seatCode: 'A2', seatType: 'standard', blockIndex: 0, status: 'available', priceVnd: 95000 },
    ];

    render(<SeatMap seats={unsortedSeats} />);

    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('data-seat-code'))).toEqual([
      'A1',
      'A2',
      'A4',
      'B1',
      'C2',
    ]);

    const a4Wrapper = buttons[2].parentElement;
    expect(a4Wrapper.className).toContain('ml-4');
  });

  it('provides WCAG AA aria-labels with prices and renders SeatLegend outside the scroll area', () => {
    const { container } = render(<SeatMap seats={sampleSeats} />);

    expect(
      screen.getByRole('button', { name: /Ghế A1, Ghế thường, 95\.000.*trống/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ghế E1, Ghế VIP, 120\.000.*trống/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ghế G1, Ghế đôi, 220\.000.*trống/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ghế D5,.*đã bán/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ghế E5,.*đang được giữ/i })
    ).toBeInTheDocument();

    const scrollContainer = container.querySelector('.overflow-x-auto');
    const legend = screen.getByLabelText('Chú thích trạng thái ghế');
    expect(scrollContainer).toBeInTheDocument();
    expect(scrollContainer.contains(legend)).toBe(false);
  });

  it('recalculates VND totals and resets CTA state when selecting and deselecting mixed seats on BookingPage', async () => {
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

    const seatA1 = await screen.findByRole('button', { name: /Ghế A1, Ghế thường/i });
    const seatE1 = screen.getByRole('button', { name: /Ghế E1, Ghế VIP/i });

    fireEvent.click(seatA1);
    fireEvent.click(seatE1);
    expect(screen.getByText('2 ghế')).toBeInTheDocument();
    expect(screen.getByText(/215\.000/)).toBeInTheDocument();

    fireEvent.click(seatA1);
    expect(screen.getByText('1 ghế')).toBeInTheDocument();
    expect(screen.getByText(/120\.000/)).toBeInTheDocument();

    fireEvent.click(seatE1);
    expect(screen.getByText('0 ghế')).toBeInTheDocument();
    expect(screen.getByText('Chưa chọn ghế')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tiếp tục chọn bắp nước' })).toBeDisabled();
  });

  it('renders room EXIT/entrance markers and price tooltip for selectable seats', () => {
    render(<SeatMap seats={sampleSeats} />);

    expect(screen.getAllByText('Lối thoát hiểm (EXIT)').length).toBe(2);
    expect(screen.getByText('Cửa vào / Lối ra')).toBeInTheDocument();

    const seatA1 = screen.getByRole('button', { name: /Ghế A1, Ghế thường/i });
    expect(seatA1).toHaveAttribute(
      'data-tooltip',
      expect.stringMatching(/A1 · Ghế thường · 95\.000/)
    );
  });
});
