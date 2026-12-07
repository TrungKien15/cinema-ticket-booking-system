import QRCode from 'qrcode';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateTicketQr } from '../src/tickets/qr.js';

const ticket = {
  bookingCode: 'CINEMA-TEST-001',
  verificationToken: 'ticket-test_A-B_C',
};

describe('generateTicketQr', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns a PNG buffer for an inline email attachment', async () => {
    const png = await generateTicketQr(ticket);

    expect(Buffer.isBuffer(png)).toBe(true);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('encodes only the version, booking code and exact verification token', async () => {
    const render = vi.spyOn(QRCode, 'toBuffer');

    await generateTicketQr({ ...ticket, customerEmail: 'customer@example.test' });

    expect(render).toHaveBeenCalledOnce();
    const [payload] = render.mock.calls[0];
    expect(JSON.parse(payload)).toEqual({ version: 1, ...ticket });
  });

  it.each([
    ['missing booking code', { verificationToken: ticket.verificationToken }],
    ['blank booking code', { ...ticket, bookingCode: '   ' }],
    ['booking code longer than 20 characters', { ...ticket, bookingCode: 'A'.repeat(21) }],
    ['missing token', { bookingCode: ticket.bookingCode }],
    ['empty token', { ...ticket, verificationToken: '' }],
    ['token with surrounding whitespace', { ...ticket, verificationToken: ' opaque ' }],
  ])('rejects a ticket with a %s before rendering', async (_, invalidTicket) => {
    const render = vi.spyOn(QRCode, 'toBuffer');

    await expect(generateTicketQr(invalidTicket)).rejects.toThrow();

    expect(render).not.toHaveBeenCalled();
  });
});
