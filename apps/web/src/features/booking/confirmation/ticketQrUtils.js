import QRCode from 'qrcode';

export const PAYMENT_METHOD_LABELS = {
  e_wallet: 'Ví điện tử',
  bank_transfer: 'Chuyển khoản ngân hàng',
  card: 'Thẻ thanh toán',
};

export const TICKET_STATUS_LABELS = {
  pending: 'Chờ thanh toán',
  confirmed: 'Đã xác nhận',
  checked_in: 'Đã soát vé',
  cancelled: 'Đã hủy',
  expired: 'Hết hạn',
};

export const TICKET_STATUS_VARIANTS = {
  pending: 'secondary',
  confirmed: 'default',
  checked_in: 'default',
  cancelled: 'destructive',
  expired: 'outline',
};

function sanitizeBookingCodeForFilename(bookingCode) {
  return String(bookingCode || 'booking')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
}

function triggerBrowserDownload(href, filename) {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}

export function buildTicketQrPayload(ticket) {
  if (typeof ticket?.qrPayload === 'string' && ticket.qrPayload.trim()) {
    return ticket.qrPayload.trim();
  }

  if (ticket?.qrPayload && typeof ticket.qrPayload === 'object') {
    return JSON.stringify(ticket.qrPayload);
  }

  const bookingCode = String(ticket?.bookingCode || '').trim();
  const payload = {
    version: 1,
    bookingCode,
  };

  if (ticket?.verificationToken) {
    payload.verificationToken = String(ticket.verificationToken);
  } else if (ticket?.bookingId) {
    payload.bookingId = String(ticket.bookingId);
  }

  return JSON.stringify(payload);
}

export function generateQrMatrix(payload) {
  const safePayload = String(payload || '').trim() || 'BOOKING';
  const qr = QRCode.create(safePayload, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const rows = [];

  for (let row = 0; row < size; row += 1) {
    const line = [];
    for (let col = 0; col < size; col += 1) {
      line.push(Boolean(qr.modules.get(row, col)));
    }
    rows.push(line);
  }

  return { size, rows };
}

export function buildQrPathData(matrix, margin = 4) {
  const parts = [];
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (matrix.rows[row][col]) {
        parts.push(`M${col + margin},${row + margin}h1v1h-1z`);
      }
    }
  }
  return parts.join('');
}

export function buildQrSvgString(payload, { margin = 4 } = {}) {
  const matrix = generateQrMatrix(payload);
  const viewBoxSize = matrix.size + margin * 2;
  const pathData = buildQrPathData(matrix, margin);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" width="256" height="256" role="img" aria-label="Mã QR vé điện tử">`,
    `<rect width="${viewBoxSize}" height="${viewBoxSize}" fill="#ffffff"/>`,
    `<path d="${pathData}" fill="#0f172a"/>`,
    '</svg>',
  ].join('');
}

export async function downloadTicketQr({ bookingCode, payload, qrImageUrl } = {}) {
  if (typeof document === 'undefined' || !document.body) {
    return { ok: false, format: null };
  }

  const fileBase = `ticket-${sanitizeBookingCodeForFilename(bookingCode)}`;

  if (qrImageUrl) {
    const ok = triggerBrowserDownload(qrImageUrl, `${fileBase}.png`);
    return { ok, format: ok ? 'png' : null };
  }

  const qrContent = String(payload || '').trim() || buildTicketQrPayload({ bookingCode });

  try {
    const dataUrl = await QRCode.toDataURL(qrContent, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
    });

    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      const ok = triggerBrowserDownload(dataUrl, `${fileBase}.png`);
      if (ok) {
        return { ok: true, format: 'png' };
      }
    }
  } catch {
    // Fallback to SVG Blob below when canvas rendering is unavailable (e.g., restricted environments)
  }

  if (typeof URL?.createObjectURL === 'function') {
    const svgString = buildQrSvgString(qrContent);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const ok = triggerBrowserDownload(objectUrl, `${fileBase}.svg`);
    if (typeof URL.revokeObjectURL === 'function') {
      globalThis.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
    return { ok, format: ok ? 'svg' : null };
  }

  const encodedSvg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    buildQrSvgString(qrContent),
  )}`;
  const ok = triggerBrowserDownload(encodedSvg, `${fileBase}.svg`);
  return { ok, format: ok ? 'svg' : null };
}

function normalizeSeatEntry(seat, index) {
  if (typeof seat === 'string') {
    const label = seat.trim();
    return {
      key: `${label || 'seat'}-${index}`,
      label,
      seatType: null,
      priceVnd: null,
    };
  }

  const label =
    seat?.seatCode ||
    (seat?.rowLabel && seat?.seatNumber !== undefined
      ? `${seat.rowLabel}${seat.seatNumber}`
      : '') ||
    seat?.id ||
    `Ghế ${index + 1}`;

  return {
    key: String(seat?.id || `${label}-${index}`),
    label: String(label),
    seatType: seat?.seatType || null,
    priceVnd: seat?.priceVnd !== undefined && seat?.priceVnd !== null ? Number(seat.priceVnd) : null,
  };
}

function normalizeComboEntry(combo, index) {
  const quantity = Math.max(1, Number(combo?.quantity ?? 1));
  const unitPriceVnd =
    combo?.unitPriceVnd !== undefined && combo?.unitPriceVnd !== null
      ? Number(combo.unitPriceVnd)
      : null;
  const subtotalVnd =
    combo?.subtotalVnd !== undefined && combo?.subtotalVnd !== null
      ? Number(combo.subtotalVnd)
      : unitPriceVnd !== null
        ? unitPriceVnd * quantity
        : null;

  return {
    key: String(combo?.id || combo?.concessionId || `${combo?.name || 'combo'}-${index}`),
    name: combo?.name || `Combo #${index + 1}`,
    quantity,
    unitPriceVnd,
    subtotalVnd,
  };
}

export function normalizeConfirmationTicket(raw, routeBookingCode = '') {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const bookingCode = String(raw.bookingCode || routeBookingCode || '').trim();
  const seats = Array.isArray(raw.seats) ? raw.seats.map(normalizeSeatEntry) : [];
  const combos = Array.isArray(raw.combos) ? raw.combos.map(normalizeComboEntry) : [];

  const derivedSeatTotal = seats.reduce((sum, seat) => sum + (seat.priceVnd || 0), 0);
  const seatTotal =
    raw.seatTotal !== undefined && raw.seatTotal !== null
      ? Number(raw.seatTotal)
      : seats.some((seat) => seat.priceVnd !== null)
        ? derivedSeatTotal
        : null;

  const derivedComboTotal = combos.reduce((sum, combo) => sum + (combo.subtotalVnd || 0), 0);
  const comboTotal =
    raw.comboTotal !== undefined && raw.comboTotal !== null
      ? Number(raw.comboTotal)
      : combos.length > 0
        ? derivedComboTotal
        : 0;

  const grandTotal = Number(
    raw.grandTotal ?? raw.totalAmountVnd ?? (seatTotal || 0) + comboTotal,
  );

  return {
    bookingId: raw.bookingId || null,
    bookingCode,
    showtimeId: raw.showtimeId || null,
    movieTitle: raw.movieTitle || '',
    cinemaName: raw.cinemaName || '',
    cinemaAddress: raw.cinemaAddress || '',
    roomName: raw.roomName || '',
    format: raw.format || '',
    startsAt: raw.startsAt || null,
    status: raw.status || 'confirmed',
    showtimeCancelled: Boolean(raw.showtimeCancelled),
    seats,
    combos,
    customerInfo: raw.customerInfo || null,
    seatTotal,
    comboTotal,
    grandTotal: Number.isFinite(grandTotal) ? grandTotal : 0,
    paymentMethod: raw.paymentMethod || null,
    transactionCode: raw.transactionCode || null,
    paidAt: raw.paidAt || null,
    verificationToken: raw.verificationToken || null,
    qrPayload: raw.qrPayload || null,
    qrImageUrl: raw.qrImageUrl || null,
  };
}
