const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

/**
 * Convert Vietnamese/Latin text into a URL-friendly slug.
 */
export function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Generate seat layout rows for a cinema room.
 * Last row uses couple seats; middle rows use VIP seats; front rows use standard seats.
 */
export function buildRoomSeats(roomId, totalRows, totalCols) {
  const seats = [];
  for (let r = 0; r < totalRows; r += 1) {
    const rowLabel = String.fromCharCode(65 + r);
    const isLastRow = r === totalRows - 1 && totalRows > 1;
    const isVipRow = r >= Math.floor(totalRows / 2) - 1 && !isLastRow && totalRows >= 4;

    const seatType = isLastRow ? 'couple' : isVipRow ? 'vip' : 'standard';
    const colsCount = isLastRow ? Math.max(1, Math.floor(totalCols / 2)) : totalCols;

    for (let c = 1; c <= colsCount; c += 1) {
      seats.push({
        room_id: roomId,
        row_label: rowLabel,
        seat_number: c,
        seat_code: `${rowLabel}${c}`,
        seat_type: seatType,
        is_active: true,
      });
    }
  }
  return seats;
}

export function buildPaginationMeta(page, pageSize, total) {
  const numericTotal = Number(total) || 0;
  return {
    page,
    pageSize,
    total: numericTotal,
    totalPages: Math.max(1, Math.ceil(numericTotal / pageSize)),
  };
}
