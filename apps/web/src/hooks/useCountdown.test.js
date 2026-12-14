import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { formatCountdownMs, parseExpiresAt, useCountdown } from './useCountdown';

describe('useCountdown (Ng2.2)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats remaining milliseconds into MM:SS', () => {
    expect(formatCountdownMs(450000)).toBe('07:30');
    expect(formatCountdownMs(65000)).toBe('01:05');
    expect(formatCountdownMs(0)).toBe('00:00');
    expect(formatCountdownMs(-2000)).toBe('00:00');
  });

  it('parses valid ISO strings and epoch timestamps', () => {
    expect(parseExpiresAt('2026-12-10T10:05:00.000Z')).toBe(Date.parse('2026-12-10T10:05:00.000Z'));
    expect(parseExpiresAt(1796897100000)).toBe(1796897100000);
    expect(parseExpiresAt(null)).toBeNull();
    expect(parseExpiresAt('invalid-date')).toBeNull();
  });

  it('counts down every second and calls onExpire once when reaching 00:00', () => {
    const onExpire = vi.fn();
    const expiresAt = new Date(Date.now() + 65000).toISOString();

    const { result } = renderHook(() => useCountdown(expiresAt, { onExpire }));

    expect(result.current.isActive).toBe(true);
    expect(result.current.formatted).toBe('01:05');
    expect(result.current.isUrgent).toBe(false);
    expect(result.current.isExpired).toBe(false);

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(result.current.formatted).toBe('00:59');
    expect(result.current.isUrgent).toBe(true);
    expect(onExpire).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(59000);
    });
    expect(result.current.formatted).toBe('00:00');
    expect(result.current.isExpired).toBe(true);
    expect(onExpire).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('fires onExpire immediately if mounted with an already expired timestamp', () => {
    const onExpire = vi.fn();
    const pastIso = new Date(Date.now() - 1000).toISOString();

    const { result } = renderHook(() => useCountdown(pastIso, { onExpire }));
    expect(result.current.isExpired).toBe(true);

    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('adjusts remaining time using clockOffsetMs to prevent client clock skew', () => {
    const onExpire = vi.fn();
    const expiresAt = new Date(Date.now() + 120_000).toISOString();

    // Server clock is 30 seconds ahead of client Date.now()
    const { result } = renderHook(() =>
      useCountdown(expiresAt, { onExpire, clockOffsetMs: 30_000 })
    );

    expect(result.current.formatted).toBe('01:30');
    expect(result.current.isExpired).toBe(false);
  });

  it('updates immediately and fires onExpire when returning to a throttled tab via visibilitychange', () => {
    const onExpire = vi.fn();
    const expiresAt = new Date(Date.now() + 30_000).toISOString();

    const { result } = renderHook(() => useCountdown(expiresAt, { onExpire }));
    expect(result.current.formatted).toBe('00:30');

    // Simulate OS/tab sleep without interval ticks firing
    vi.setSystemTime(new Date('2026-12-10T10:01:00.000Z'));

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current.formatted).toBe('00:00');
    expect(result.current.isExpired).toBe(true);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
