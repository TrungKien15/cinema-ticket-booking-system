import { describe, expect, it } from 'vitest';
import { formatCurrencyVND, formatDateTimeVN, formatDateVN, formatTimeVN } from './utils';

// The display formats that the course spec (§3.4) fixes, in Asia/Ho_Chi_Minh whatever the device timezone.
describe('Vietnamese display formats', () => {
  it('formats money, dates and times as the spec asks', () => {
    expect(formatCurrencyVND(95000)).toMatch(/^95\.000\s₫$/);
    expect(formatDateVN('2026-12-20T12:30:00.000Z')).toBe('20/12/2026');
    expect(formatTimeVN('2026-12-20T12:30:00.000Z')).toBe('19:30');
    expect(formatDateTimeVN('2026-12-20T12:30:00.000Z')).toBe('19:30 20/12/2026');
  });

  it('rolls over to the next Vietnamese day at midnight', () => {
    expect(formatDateTimeVN('2026-12-20T17:05:00.000Z')).toBe('00:05 21/12/2026');
  });
});
