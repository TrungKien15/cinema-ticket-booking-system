import { describe, expect, it } from 'vitest';
import { previewCancellation } from './bookingCancelApi';

const now = Date.parse('2026-12-20T05:00:00.000Z');
const HOUR = 3_600_000;

function ticket(hoursLeft, changes) {
  return {
    status: 'confirmed', totalAmountVnd: 95_001, showtimeCancelled: false,
    startsAt: new Date(now + hoursLeft * HOUR).toISOString(), ...changes,
  };
}

describe('previewCancellation', () => {
  it.each([
    [24, 100, 95_001],
    [23.99, 50, 47_501],
    [2, 50, 47_501],
  ])('refunds by the time left: %s hours', (hours, refundPercentage, refundAmountVnd) => {
    expect(previewCancellation(ticket(hours), now)).toEqual({ eligible: true, refundPercentage, refundAmountVnd });
  });

  it('closes less than two hours before the showtime', () => {
    expect(previewCancellation(ticket(1.99), now)).toEqual({ eligible: false });
  });

  it('refunds in full when the cinema cancelled the showtime, whatever the time left', () => {
    expect(previewCancellation(ticket(-5, { showtimeCancelled: true }), now)).toMatchObject({ refundPercentage: 100 });
  });

  it.each(['pending', 'checked_in', 'cancelled', 'expired'])('offers nothing for a %s booking', (status) => {
    expect(previewCancellation(ticket(48, { status }), now)).toBeNull();
  });
});
