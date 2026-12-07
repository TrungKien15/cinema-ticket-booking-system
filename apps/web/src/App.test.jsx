import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';

describe('App & HomePage integration', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('renders Cinema Booking header and navigation links', async () => {
    render(<App />);
    const brandMatches = await screen.findAllByText(/Cinema Booking/i);
    expect(brandMatches.length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Trang chủ' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Phim & Lịch chiếu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tra cứu vé' })).toBeInTheDocument();
  });

  it('renders now showing movies by default and switches to upcoming tab', async () => {
    render(<App />);

    const nowShowingTab = await screen.findByRole('tab', { name: /Đang chiếu \(6\)/i });
    expect(nowShowingTab).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { level: 3, name: /Địa Đạo: Mặt Trời Trong Bóng Tối/i })
    ).toBeInTheDocument();

    const upcomingTab = screen.getByRole('tab', { name: /Sắp chiếu \(4\)/i });
    fireEvent.click(upcomingTab);

    expect(upcomingTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Mưa Đỏ' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: /Avatar: Lửa Và Tro Tàn/i })
    ).toBeInTheDocument();
  });
});
