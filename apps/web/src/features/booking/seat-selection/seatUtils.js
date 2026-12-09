/**
 * Pure helper utilities for seat selection, VND pricing, and lone-seat (orphan gap) validation.
 */

export function isSeatOccupiedOnServer(seat) {
  if (!seat) return false;
  if (seat.status === 'sold') return true;
  if (seat.status === 'held' && !seat.isHeldByMe) return true;
  return false;
}

export function isSeatSelectable(seat) {
  return Boolean(seat) && !isSeatOccupiedOnServer(seat);
}

/**
 * Group a flat list of seats into contiguous row blocks separated by aisle/blockIndex.
 * Couple seats are excluded from lone-seat validation because they are sold as pairs.
 */
function buildRowBlocks(seats) {
  const blockMap = new Map();

  for (const seat of seats) {
    if (!seat || seat.seatType === 'couple') {
      continue;
    }
    const blockIdx = seat.blockIndex ?? 0;
    const key = `${seat.rowLabel}::${blockIdx}`;
    if (!blockMap.has(key)) {
      blockMap.set(key, []);
    }
    blockMap.get(key).push(seat);
  }

  for (const blockSeats of blockMap.values()) {
    blockSeats.sort((a, b) => a.seatNumber - b.seatNumber);
  }

  return blockMap;
}

/**
 * Find all lone (single isolated) available seats in a seat matrix given currently selected seat IDs.
 *
 * Inside a contiguous block of >= 2 non-couple seats, an available seat at index `i`
 * is considered a lone seat if both of its neighbors (or block edges/aisles) are unavailable:
 *   - left blocked: i === 0 || left seat is occupied/selected
 *   - right blocked: i === block.length - 1 || right seat is occupied/selected
 */
export function findLoneSeats(seats = [], selectedSeatIds = []) {
  if (!Array.isArray(seats) || seats.length === 0) {
    return [];
  }

  const selectedSet = new Set(selectedSeatIds);
  const blockMap = buildRowBlocks(seats);
  const loneSeats = [];

  for (const blockSeats of blockMap.values()) {
    if (blockSeats.length < 2) {
      continue;
    }

    const occupiedFlags = blockSeats.map(
      (seat) => isSeatOccupiedOnServer(seat) || selectedSet.has(seat.id)
    );

    for (let i = 0; i < blockSeats.length; i += 1) {
      if (occupiedFlags[i]) {
        continue;
      }

      const leftBlocked = i === 0 || occupiedFlags[i - 1];
      const rightBlocked = i === blockSeats.length - 1 || occupiedFlags[i + 1];

      if (leftBlocked && rightBlocked) {
        loneSeats.push(blockSeats[i]);
      }
    }
  }

  return loneSeats;
}

/**
 * Validate user seat selection without penalizing pre-existing lone seats on the server.
 * Computes set difference: afterLoneSeats \ beforeLoneSeats.
 */
export function validateSeatSelection(seats = [], selectedSeatIds = []) {
  if (!Array.isArray(selectedSeatIds) || selectedSeatIds.length === 0) {
    return { valid: true, loneSeats: [], message: null };
  }

  const beforeLoneSeats = findLoneSeats(seats, []);
  const beforeIds = new Set(beforeLoneSeats.map((s) => s.id));
  const afterLoneSeats = findLoneSeats(seats, selectedSeatIds);

  const newLoneSeats = afterLoneSeats.filter((s) => !beforeIds.has(s.id));

  if (newLoneSeats.length === 0) {
    return { valid: true, loneSeats: [], message: null };
  }

  const codes = newLoneSeats.map((s) => s.seatCode).join(', ');
  return {
    valid: false,
    loneSeats: newLoneSeats,
    message: `Không được để trống ghế lẻ (${codes}). Vui lòng chọn ghế liền kề hoặc đổi vị trí.`,
  };
}

export function calculateSeatsTotal(seats = [], selectedSeatIds = []) {
  if (!Array.isArray(seats) || !Array.isArray(selectedSeatIds) || selectedSeatIds.length === 0) {
    return 0;
  }
  const selectedSet = new Set(selectedSeatIds);
  return seats.reduce((sum, seat) => {
    if (seat && selectedSet.has(seat.id)) {
      return sum + (Number(seat.priceVnd) || 0);
    }
    return sum;
  }, 0);
}
