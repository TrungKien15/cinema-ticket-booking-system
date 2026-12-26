import { describe, expect, it } from 'vitest';
import { canCheckIn, checkInErrorMessage } from './staffApi';
import { parseTicketQr } from './ticketQr';

describe('parseTicketQr', () => {
  it('reads the booking code and token from an e-ticket QR', () => {
    const text = JSON.stringify({ version: 1, bookingCode: 'K47A-QAXP-820', verificationToken: 'signed-token' });
    expect(parseTicketQr(text)).toEqual({ bookingCode: 'K47A-QAXP-820', verificationToken: 'signed-token' });
  });

  it('accepts a bare booking code', () => {
    expect(parseTicketQr('  K47A-QAXP-820 ')).toMatchObject({ bookingCode: 'K47A-QAXP-820' });
  });

  it.each([
    ['empty text', '   '],
    ['broken JSON', '{"version":1,'],
    ['another JSON document', '{"hello":"world"}'],
    ['an unknown QR version', JSON.stringify({ version: 2, bookingCode: 'K47A' })],
    ['an overlong code', 'A'.repeat(21)],
    ['a URL or other long text', 'https://example.com/some/very/long/path'],
  ])('rejects %s', (_label, text) => {
    expect(parseTicketQr(text)).toBeNull();
  });
});

describe('checkInErrorMessage', () => {
  it('explains each refusal from the API in Vietnamese', () => {
    expect(checkInErrorMessage({ status: 409, code: 'ALREADY_CHECKED_IN' })).toBe('Vé này đã được soát trước đó.');
    expect(checkInErrorMessage({ status: 409, code: 'SHOWTIME_CANCELLED' })).toBe('Suất chiếu của vé đã bị hủy.');
    expect(checkInErrorMessage({ status: 409, code: 'CHECK_IN_TOO_EARLY' })).toMatch('60 phút trước giờ chiếu');
    expect(checkInErrorMessage({ status: 401 })).toMatch('đăng nhập lại');
    expect(checkInErrorMessage({ status: 403, code: 'FORBIDDEN' })).toMatch('không có quyền');
    expect(checkInErrorMessage({ status: 429 })).toMatch('quá nhanh');
    expect(checkInErrorMessage(new TypeError('Failed to fetch'))).toMatch('kiểm tra kết nối');
  });
});

describe('canCheckIn', () => {
  const base = { role: 'staff', status: 'active', cinemaId: '10000000-0000-4000-8000-000000000001' };

  it('admits active staff and managers with a cinema, and any active admin', () => {
    expect(canCheckIn(base)).toBe(true);
    expect(canCheckIn({ ...base, role: 'manager' })).toBe(true);
    expect(canCheckIn({ ...base, role: 'admin', cinemaId: null })).toBe(true);
  });

  it('refuses customers, locked accounts and unassigned staff', () => {
    expect(canCheckIn({ ...base, role: 'customer' })).toBe(false);
    expect(canCheckIn({ ...base, status: 'locked' })).toBe(false);
    expect(canCheckIn({ ...base, cinemaId: null })).toBe(false);
    expect(canCheckIn(null)).toBe(false);
  });
});
