import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDebounce } from './useDebounce';

describe('useDebounce', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the initial value immediately', () => {
    const { result } = renderHook(({ value }) => useDebounce(value, 300), {
      initialProps: { value: 'Dune' },
    });
    expect(result.current).toBe('Dune');
  });

  it('updates value only after the specified delay', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 300), {
      initialProps: { value: '' },
    });

    rerender({ value: 'Địa Đạo' });
    expect(result.current).toBe('');

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe('');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('Địa Đạo');
  });

  it('cancels pending timer when value changes rapidly', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 300), {
      initialProps: { value: '' },
    });

    rerender({ value: 'Th' });
    act(() => vi.advanceTimersByTime(150));

    rerender({ value: 'Thám Tử' });
    act(() => vi.advanceTimersByTime(150));
    expect(result.current).toBe('');

    act(() => vi.advanceTimersByTime(150));
    expect(result.current).toBe('Thám Tử');
  });
});
