import { afterEach, describe, expect, it, vi } from 'vitest';
import QRCode from 'qrcode';
import {
  buildQrPathData,
  buildQrSvgString,
  buildTicketQrPayload,
  downloadTicketQr,
  generateQrMatrix,
  normalizeConfirmationTicket,
} from './ticketQrUtils.js';

describe('ticketQrUtils (Ng3.3)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds Khang-compatible QR payload with verificationToken when present', () => {
    const payload = buildTicketQrPayload({
      bookingCode: 'CIN2026',
      bookingId: 'bk-1',
      verificationToken: 'ver-tok-123',
    });

    expect(JSON.parse(payload)).toEqual({
      version: 1,
      bookingCode: 'CIN2026',
      verificationToken: 'ver-tok-123',
    });
  });

  it('falls back to bookingId in QR payload when verificationToken is absent', () => {
    const payload = buildTicketQrPayload({
      bookingCode: 'CIN2026',
      bookingId: 'bk-2',
    });

    expect(JSON.parse(payload)).toEqual({
      version: 1,
      bookingCode: 'CIN2026',
      bookingId: 'bk-2',
    });
  });

  it('preserves explicit qrPayload string or object verbatim', () => {
    expect(buildTicketQrPayload({ qrPayload: 'RAW-QR-DATA' })).toBe('RAW-QR-DATA');
    expect(buildTicketQrPayload({ qrPayload: { version: 2, code: 'ABC' } })).toBe(
      '{"version":2,"code":"ABC"}',
    );
  });

  it('generates deterministic QR matrix and SVG markup', () => {
    const matrix = generateQrMatrix('{"version":1,"bookingCode":"CIN2026"}');
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect(matrix.rows).toHaveLength(matrix.size);

    const pathData = buildQrPathData(matrix, 2);
    expect(pathData.startsWith('M')).toBe(true);

    const svg = buildQrSvgString('CIN2026');
    expect(svg).toContain('<svg ');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<path d="M');
  });

  it('normalizes local PaymentStep snapshots with object seats and combos', () => {
    const normalized = normalizeConfirmationTicket({
      bookingId: 'bk-1',
      bookingCode: 'CIN2026',
      showtimeId: 'st-1',
      movieTitle: 'Địa Đạo',
      cinemaName: 'CGV Sư Vạn Hạnh',
      roomName: 'Phòng 01',
      format: '2D',
      startsAt: '2026-12-20T12:00:00.000Z',
      seats: [
        { id: 'E5', rowLabel: 'E', seatNumber: 5, seatType: 'vip', priceVnd: 110000 },
        { id: 'E6', rowLabel: 'E', seatNumber: 6, seatType: 'vip', priceVnd: 110000 },
      ],
      combos: [{ id: 'cb-1', name: 'Combo Bắp Nước', unitPriceVnd: 85000, quantity: 2 }],
      customerInfo: { fullName: 'Nguyễn Văn A', email: 'a@example.com', phoneNumber: '0901234567' },
      paymentMethod: 'e_wallet',
      transactionCode: 'PAY123',
      paidAt: '2026-12-15T10:00:00.000Z',
    });

    expect(normalized.seats.map((seat) => seat.label)).toEqual(['E5', 'E6']);
    expect(normalized.seatTotal).toBe(220000);
    expect(normalized.comboTotal).toBe(170000);
    expect(normalized.grandTotal).toBe(390000);
  });

  it('normalizes public lookupBookingTicket responses with string seats and totalAmountVnd', () => {
    const normalized = normalizeConfirmationTicket(
      {
        bookingCode: 'CINLOOK',
        movieTitle: 'Mưa Đỏ',
        cinemaName: 'Galaxy Nguyễn Du',
        cinemaAddress: '116 Nguyễn Du, Q1',
        roomName: 'Phòng 03',
        format: 'IMAX',
        startsAt: '2026-12-22T13:00:00.000Z',
        status: 'confirmed',
        totalAmountVnd: 240000,
        paidAt: '2026-12-15T09:30:00.000Z',
        seats: ['F4', 'F5'],
      },
      'CINLOOK',
    );

    expect(normalized.bookingCode).toBe('CINLOOK');
    expect(normalized.cinemaAddress).toBe('116 Nguyễn Du, Q1');
    expect(normalized.seats.map((seat) => seat.label)).toEqual(['F4', 'F5']);
    expect(normalized.grandTotal).toBe(240000);
    expect(normalized.customerInfo).toBeNull();
  });

  it('downloads PNG directly when qrImageUrl or QRCode.toDataURL succeeds', async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    const fromUrl = await downloadTicketQr({
      bookingCode: 'CIN 2026',
      qrImageUrl: 'data:image/png;base64,ZmFrZQ==',
    });
    expect(fromUrl).toEqual({ ok: true, format: 'png' });
    expect(clickSpy).toHaveBeenCalledTimes(1);

    vi.spyOn(QRCode, 'toDataURL').mockResolvedValueOnce('data:image/png;base64,cG5n');
    const fromCanvas = await downloadTicketQr({
      bookingCode: 'CIN2026',
      payload: 'CIN2026',
    });
    expect(fromCanvas).toEqual({ ok: true, format: 'png' });
    expect(clickSpy).toHaveBeenCalledTimes(2);
  });

  it('falls back to SVG Blob download when canvas toDataURL is unavailable', async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    vi.spyOn(QRCode, 'toDataURL').mockRejectedValueOnce(new Error('Canvas unsupported'));
    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/qr-ticket');

    const result = await downloadTicketQr({
      bookingCode: 'CIN2026',
      payload: '{"version":1,"bookingCode":"CIN2026"}',
    });

    expect(result).toEqual({ ok: true, format: 'svg' });
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
