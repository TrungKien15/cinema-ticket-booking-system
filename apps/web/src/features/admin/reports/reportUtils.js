import { getDateKeyVN } from '@/lib/utils';

export const PERIODS = {
  '7d': '7 ngày qua',
  '30d': '30 ngày qua',
  month: 'Tháng này',
};

function shiftDateKey(key, days) {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The inclusive date range of a preset period, in Vietnam dates. */
export function periodRange(period, now = new Date()) {
  const today = getDateKeyVN(now);
  if (period === 'month') return { from: `${today.slice(0, 8)}01`, to: today };
  return { from: shiftDateKey(today, period === '30d' ? -29 : -6), to: today };
}

/**
 * Rank rows by value, largest first, and fold everything past `limit`
 * into one "Khác" row so a long tail never gets its own bar. Rates cannot be
 * added up, so that row has no `occupancyRate`.
 */
export function rankWithOther(rows, { value, label, limit = 8 }) {
  const ranked = [...rows].sort((a, b) => b[value] - a[value] || String(a[label]).localeCompare(String(b[label]), 'vi'));
  if (ranked.length <= limit) return ranked;
  const kept = ranked.slice(0, limit - 1);
  const rest = ranked.slice(limit - 1);
  const other = { [label]: `Khác (${rest.length})`, isOther: true };
  for (const key of Object.keys(rest[0])) {
    if (key !== 'occupancyRate' && typeof rest[0][key] === 'number') other[key] = rest.reduce((sum, row) => sum + row[key], 0);
  }
  return [...kept, other];
}

export function formatPercent(rate) {
  return new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 }).format(rate);
}

export function formatCompactVND(amount) {
  return `${new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 2 }).format(amount)} ₫`;
}
