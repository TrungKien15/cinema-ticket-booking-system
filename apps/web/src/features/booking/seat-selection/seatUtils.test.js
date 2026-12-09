import { describe, it, expect } from 'vitest';
import {
  calculateSeatsTotal,
  findLoneSeats,
  isSeatOccupiedOnServer,
  isSeatSelectable,
  validateSeatSelection,
} from './seatUtils';

function makeSeat(rowLabel, seatNumber, overrides = {}) {
  const blockIndex = overrides.blockIndex ?? 0;
  return {
    id: `${rowLabel}${seatNumber}`,
    rowLabel,
    seatNumber,
    seatCode: `${rowLabel}${seatNumber}`,
    seatType: 'standard',
    blockIndex,
    status: 'available',
    isHeldByMe: false,
    priceVnd: 95000,
    ...overrides,
  };
}

describe('seatUtils (Ng2.2)', () => {
  it('allows selecting a valid contiguous group from block edge', () => {
    const seats = [
      makeSeat('A', 1),
      makeSeat('A', 2),
      makeSeat('A', 3),
      makeSeat('A', 4),
    ];

    const result = validateSeatSelection(seats, ['A1', 'A2']);
    expect(result.valid).toBe(true);
    expect(result.loneSeats).toEqual([]);
    expect(result.message).toBeNull();
  });

  it('flags leaving a single middle empty seat between two selected seats', () => {
    const seats = [
      makeSeat('A', 1),
      makeSeat('A', 2),
      makeSeat('A', 3),
      makeSeat('A', 4),
      makeSeat('A', 5),
    ];

    const result = validateSeatSelection(seats, ['A1', 'A3']);
    expect(result.valid).toBe(false);
    expect(result.loneSeats.map((s) => s.seatCode)).toEqual(['A2']);
    expect(result.message).toContain('A2');
  });

  it('flags leaving a single empty seat against the block edge or aisle', () => {
    const seats = [
      makeSeat('B', 1),
      makeSeat('B', 2),
      makeSeat('B', 3),
      makeSeat('B', 4),
    ];

    const result = validateSeatSelection(seats, ['B2']);
    expect(result.valid).toBe(false);
    expect(result.loneSeats.map((s) => s.seatCode)).toEqual(['B1']);
  });

  it('separates contiguous blocks by aisle so selecting across aisle does not create false positives or miss edge gaps', () => {
    const seats = [
      makeSeat('C', 1, { blockIndex: 0 }),
      makeSeat('C', 2, { blockIndex: 0 }),
      makeSeat('C', 3, { blockIndex: 0 }),
      makeSeat('C', 4, { blockIndex: 1 }),
      makeSeat('C', 5, { blockIndex: 1 }),
      makeSeat('C', 6, { blockIndex: 1 }),
    ];

    // Selecting C3 (end of block 0) + C4 (start of block 1) leaves [C1,C2] and [C5,C6] -> valid
    expect(validateSeatSelection(seats, ['C3', 'C4']).valid).toBe(true);

    // Selecting C1 + C2 leaves C3 isolated before the aisle even though C4 across the aisle is free
    const edgeByAisle = validateSeatSelection(seats, ['C1', 'C2']);
    expect(edgeByAisle.valid).toBe(false);
    expect(edgeByAisle.loneSeats.map((s) => s.seatCode)).toEqual(['C3']);
  });

  it('does not penalize pre-existing lone seats already isolated on the server', () => {
    const seats = [
      makeSeat('D', 1, { status: 'available' }), // pre-existing lone seat between left edge and D2(sold)
      makeSeat('D', 2, { status: 'sold' }),
      makeSeat('D', 3, { status: 'sold' }),
      makeSeat('D', 4, { status: 'available' }),
      makeSeat('D', 5, { status: 'available' }),
      makeSeat('D', 6, { status: 'available' }),
    ];

    expect(findLoneSeats(seats, []).map((s) => s.seatCode)).toEqual(['D1']);

    // User selects D4, leaving D5-D6 free -> D1 was pre-existing so selection is valid
    const res = validateSeatSelection(seats, ['D4']);
    expect(res.valid).toBe(true);
    expect(res.loneSeats).toEqual([]);
  });

  it('ignores couple seats when checking lone-seat rules', () => {
    const seats = [
      makeSeat('G', 1, { seatType: 'couple', blockIndex: 0, priceVnd: 190000 }),
      makeSeat('G', 2, { seatType: 'couple', blockIndex: 0, priceVnd: 190000 }),
      makeSeat('G', 3, { seatType: 'couple', blockIndex: 1, priceVnd: 190000 }),
      makeSeat('G', 4, { seatType: 'couple', blockIndex: 1, priceVnd: 190000 }),
    ];

    // Selecting G1 leaves G2 alone in block 0, but couple seats bypass the lone-seat rule
    const res = validateSeatSelection(seats, ['G1']);
    expect(res.valid).toBe(true);
    expect(res.loneSeats).toEqual([]);
  });

  it('detects newly introduced lone seat when user deselects the middle seat of 3 selected seats', () => {
    const seats = [
      makeSeat('E', 1),
      makeSeat('E', 2),
      makeSeat('E', 3),
      makeSeat('E', 4),
      makeSeat('E', 5),
    ];

    // Initially [E1, E2, E3] -> valid
    expect(validateSeatSelection(seats, ['E1', 'E2', 'E3']).valid).toBe(true);

    // User deselects E2 -> [E1, E3] leaves E2 isolated in the middle -> invalid
    const afterDeselect = validateSeatSelection(seats, ['E1', 'E3']);
    expect(afterDeselect.valid).toBe(false);
    expect(afterDeselect.loneSeats.map((s) => s.seatCode)).toEqual(['E2']);
  });

  it('respects held seats with isHeldByMe when determining server occupancy and selectability', () => {
    const myHeld = makeSeat('F', 1, { status: 'held', isHeldByMe: true });
    const otherHeld = makeSeat('F', 2, { status: 'held', isHeldByMe: false });
    const soldSeat = makeSeat('F', 3, { status: 'sold' });

    expect(isSeatOccupiedOnServer(myHeld)).toBe(false);
    expect(isSeatSelectable(myHeld)).toBe(true);

    expect(isSeatOccupiedOnServer(otherHeld)).toBe(true);
    expect(isSeatSelectable(otherHeld)).toBe(false);

    expect(isSeatOccupiedOnServer(soldSeat)).toBe(true);
    expect(isSeatSelectable(soldSeat)).toBe(false);
  });

  it('calculates total price in VND accurately for mixed seat types', () => {
    const seats = [
      makeSeat('A', 1, { seatType: 'standard', priceVnd: 95000 }),
      makeSeat('E', 1, { seatType: 'vip', priceVnd: 120000 }),
      makeSeat('G', 1, { seatType: 'couple', priceVnd: 190000 }),
    ];

    expect(calculateSeatsTotal(seats, [])).toBe(0);
    expect(calculateSeatsTotal(seats, ['A1', 'E1', 'G1'])).toBe(405000);
  });
});
