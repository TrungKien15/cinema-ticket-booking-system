import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ticketLookupAction } from './ticketLookupAction';

const lookup = vi.fn();
const ticket = {
  bookingCode: 'K47A-QAXP-820', movieTitle: 'Mưa Đỏ', cinemaName: 'Cinema Quận 1', cinemaAddress: '123 Nguyễn Huệ',
  roomName: 'Phòng 01', startsAt: '2026-12-07T12:30:00.000Z', format: '2D', status: 'confirmed', seats: ['A1'],
  totalAmountVnd: 95_000, paidAt: '2026-12-07T03:00:00.000Z', showtimeCancelled: false,
};
const reply = (status, data) => new Response(JSON.stringify(data), { status });
const post = (fields) => ticketLookupAction({
  request: { formData: async () => new Map(Object.entries(fields)) },
});

describe('ticketLookupAction', () => {
  beforeEach(() => vi.stubGlobal('fetch', lookup.mockReset()));
  afterEach(() => vi.unstubAllGlobals());

  it('returns the ticket for the trimmed code', async () => {
    lookup.mockResolvedValue(reply(200, { success: true, data: ticket }));
    expect(await post({ bookingCode: ` ${ticket.bookingCode} ` })).toEqual({ ticket });
    expect(JSON.parse(lookup.mock.calls[0][1].body)).toEqual({ bookingCode: ticket.bookingCode });
  });

  it.each([['a blank code', { bookingCode: '  ' }], ['a missing code', {}]])(
    'refuses %s without calling the API', async (_name, fields) => {
      expect(await post(fields)).toEqual({ error: expect.any(String) });
      expect(lookup).not.toHaveBeenCalled();
    });

  it.each([
    [404, { code: 'BOOKING_NOT_FOUND' }, 'Không tìm thấy vé theo mã đặt chỗ.'],
    [429, { code: 'RATE_LIMITED' }, 'Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau.'],
    [500, { code: 'INTERNAL_ERROR' }, 'Chưa thể tra cứu vé. Vui lòng thử lại.'],
  ])('returns a message instead of throwing on %i', async (status, error, message) => {
    lookup.mockResolvedValue(reply(status, { success: false, error }));
    expect(await post({ bookingCode: 'OTHER' })).toEqual({ error: message });
  });
});
