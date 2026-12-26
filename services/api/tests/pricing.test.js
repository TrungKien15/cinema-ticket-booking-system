import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/db.js', () => ({ db: vi.fn() }));
const { getDayTypesVN, seatPriceVnd } = await import('../src/catalog/pricing.js');

describe('getDayTypesVN', () => {
  it.each([
    ['2026-12-28T12:00:00+07:00', ['weekday']],
    ['2026-12-26T12:00:00+07:00', ['weekend']],
    // Still Thursday in UTC, but already New Year's Day in Vietnam.
    ['2026-12-31T17:00:00Z', ['holiday', 'weekday']],
    ['2027-04-30T20:00:00+07:00', ['holiday', 'weekday']],
    ['2027-05-01T20:00:00+07:00', ['holiday', 'weekend']],
    ['2027-09-02T20:00:00+07:00', ['holiday', 'weekday']],
    ['2027-11-24T20:00:00+07:00', ['holiday', 'weekday']],
    ['2027-04-16T20:00:00+07:00', ['holiday', 'weekday']],
    // Tết 2027: New Year's Eve on 05/02 to the fourth day on 09/02.
    ['2027-02-04T20:00:00+07:00', ['weekday']],
    ['2027-02-05T20:00:00+07:00', ['holiday', 'weekday']],
    ['2027-02-09T20:00:00+07:00', ['holiday', 'weekday']],
    ['2027-02-10T20:00:00+07:00', ['weekday']],
  ])('%s is %j', (date, expected) => {
    expect(getDayTypesVN(date)).toEqual(expected);
  });
});

describe('seatPriceVnd', () => {
  const rule = (day_type, price_vnd, seat_type = 'standard', format = '2D') => ({ format, seat_type, day_type, price_vnd });
  const at = (starts_at) => ({ format: '2D', starts_at, base_price_vnd: 95000 });
  const rules = [rule('weekday', 85000), rule('weekend', 99000), rule('holiday', 150000), rule('weekday', 999000, 'standard', 'IMAX')];

  it('uses the rule of the day, and the holiday rule on holidays', () => {
    expect(seatPriceVnd(rules, at('2026-12-28T12:00:00+07:00'), 'standard')).toBe(85000);
    expect(seatPriceVnd(rules, at('2027-01-01T12:00:00+07:00'), 'standard')).toBe(150000);
  });

  it('falls back to the day of the week on a holiday without a price, then to the base price', () => {
    const withoutHoliday = rules.filter((item) => item.day_type !== 'holiday');
    expect(seatPriceVnd(withoutHoliday, at('2027-05-01T12:00:00+07:00'), 'standard')).toBe(99000);
    expect(seatPriceVnd(rules, at('2027-01-01T12:00:00+07:00'), 'vip')).toBe(120000);
  });
});
