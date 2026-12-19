import { describe, expect, it } from 'vitest';
import { revenueReportErrorMessage, revenueReportSchema } from './revenueReportApi';
import { formatCompactVND, formatPercent, periodRange, rankWithOther } from './reportUtils';

describe('periodRange', () => {
  // 16:30 UTC on 31/12 is 23:30 on 31/12 in Vietnam (UTC+7).
  const lateNightVN = new Date('2026-12-31T16:30:00Z');

  it('counts days in Vietnam time, inclusive of today', () => {
    expect(periodRange('7d', lateNightVN)).toEqual({ from: '2026-12-25', to: '2026-12-31' });
    expect(periodRange('30d', lateNightVN)).toEqual({ from: '2026-12-02', to: '2026-12-31' });
    expect(periodRange('month', lateNightVN)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('rolls over to the next Vietnam day before UTC does', () => {
    expect(periodRange('month', new Date('2026-12-31T17:30:00Z'))).toEqual({ from: '2027-01-01', to: '2027-01-01' });
  });

  it('crosses month boundaries', () => {
    expect(periodRange('7d', new Date('2026-03-02T05:00:00Z'))).toEqual({ from: '2026-02-24', to: '2026-03-02' });
  });
});

describe('rankWithOther', () => {
  const rows = [
    { name: 'B', revenueVnd: 5, ticketsSold: 1 },
    { name: 'A', revenueVnd: 5, ticketsSold: 2 },
    { name: 'C', revenueVnd: 9, ticketsSold: 3 },
    { name: 'D', revenueVnd: 1, ticketsSold: 4 },
  ];

  it('sorts largest first and breaks ties by name', () => {
    expect(rankWithOther(rows, { value: 'revenueVnd', label: 'name' }).map((row) => row.name)).toEqual(['C', 'A', 'B', 'D']);
  });

  it('folds rows past the limit into one summed "Khác" row', () => {
    expect(rankWithOther(rows, { value: 'revenueVnd', label: 'name', limit: 3 })).toEqual([
      rows[2], rows[1], { name: 'Khác (2)', isOther: true, revenueVnd: 6, ticketsSold: 5 },
    ]);
  });

  it('does not change the input', () => {
    const copy = structuredClone(rows);
    rankWithOther(rows, { value: 'revenueVnd', label: 'name', limit: 2 });
    expect(rows).toEqual(copy);
  });
});

describe('formatting', () => {
  it('formats percentages and compact amounts the Vietnamese way', () => {
    expect(formatPercent(0.4234)).toBe('42,3%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatCompactVND(12_500_000)).toMatch(/^12,5\s?Tr ₫$/);
  });
});

describe('revenue report contract', () => {
  it('rejects rates outside 0..1 and negative money', () => {
    const base = {
      from: '2026-12-01', to: '2026-12-02', cinemaId: null, byMovie: [], byCinema: [], occupancyByRoom: [],
      summary: { revenueVnd: 0, ticketRevenueVnd: 0, comboRevenueVnd: 0, ticketsSold: 0, bookingsCount: 0, occupancyRate: 0 },
    };
    expect(revenueReportSchema.safeParse(base).success).toBe(true);
    expect(revenueReportSchema.safeParse({ ...base, summary: { ...base.summary, occupancyRate: 42 } }).success).toBe(false);
    expect(revenueReportSchema.safeParse({ ...base, summary: { ...base.summary, revenueVnd: -1 } }).success).toBe(false);
  });

  it('explains failures in Vietnamese', () => {
    expect(revenueReportErrorMessage({ status: 403 })).toMatch('không có quyền');
    expect(revenueReportErrorMessage({ status: 422 })).toMatch('không hợp lệ');
    expect(revenueReportErrorMessage({ name: 'ZodError' })).toMatch('không đúng định dạng');
    expect(revenueReportErrorMessage(new TypeError('Failed to fetch'))).toMatch('kiểm tra kết nối');
  });
});
