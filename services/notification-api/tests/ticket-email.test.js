import { describe, expect, it } from 'vitest';
import { buildTicketEmail } from '../src/tickets/email.js';

const ticket = {
  cinemaName: 'CinemaHub Nguyễn Văn Cừ',
  movieTitle: 'Mưa Đỏ',
  showtimeStartsAt: '2026-12-09T18:30:00Z',
  roomName: 'Phòng 02',
  seatCodes: ['D05', 'D06'],
  combos: [{ name: 'Combo bắp caramel', quantity: 2 }, { name: 'Nước suối', quantity: 1 }],
  bookingCode: 'CINEMA-TEST-021',
  verificationToken: 'ticket-test_A-B_C',
};

describe('buildTicketEmail', () => {
  it('renders the cinema, film, showtime, room, seats, concessions and booking code', async () => {
    const { html } = await buildTicketEmail(ticket);

    for (const value of [
      ticket.cinemaName, ticket.movieTitle, '01:30 · 10/12/2026', ticket.roomName,
      'D05, D06', '2 × Combo bắp caramel, 1 × Nước suối', ticket.bookingCode,
    ]) {
      expect(html).toContain(value);
    }
    expect(html).not.toContain(ticket.verificationToken);
  });

  it('uses the same Vietnam showtime for timestamps with an explicit offset', async () => {
    const { html } = await buildTicketEmail({ ...ticket, showtimeStartsAt: '2026-12-10T01:30:00+07:00' });

    expect(html).toContain('01:30 · 10/12/2026');
  });

  it('provides plain-text ticket details and the QR attachment name', async () => {
    const { subject, text } = await buildTicketEmail(ticket);

    expect(subject).toBe('Vé điện tử Cinema Booking');
    expect(text).toContain('Ghế: D05, D06');
    expect(text).toContain('Mã đặt vé: CINEMA-TEST-021');
    expect(text).toContain('ticket-qr.png');
  });

  it('shows a useful label when no combo was ordered', async () => {
    const { html, text } = await buildTicketEmail({ ...ticket, combos: undefined });

    expect(html).toContain('Không đặt combo');
    expect(text).toContain('Bắp nước: Không đặt combo');
  });

  it('references the logo and QR as two inline PNG attachments', async () => {
    const { html, attachments } = await buildTicketEmail(ticket);

    expect(attachments.map(({ filename }) => filename)).toEqual(['cinema-logo.png', 'ticket-qr.png']);
    expect(new Set(attachments.map(({ cid }) => cid)).size).toBe(2);
    for (const { cid, content, contentType } of attachments) {
      expect(html).toContain(`src="cid:${cid}"`);
      expect(contentType).toBe('image/png');
      expect(content.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    }
  });

  it('escapes ticket content interpolated into HTML', async () => {
    const { html } = await buildTicketEmail({
      ...ticket,
      movieTitle: 'A & B <C> "D" \'E\'',
      combos: [{ name: '<b>Bắp</b>', quantity: 1 }],
    });

    expect(html).toContain('A &amp; B &lt;C&gt; &quot;D&quot; &#39;E&#39;');
    expect(html).toContain('&lt;b&gt;Bắp&lt;/b&gt;');
    expect(html).not.toContain('<b>Bắp</b>');
  });

  it.each([
    ['a showtime without an offset', { showtimeStartsAt: '2026-12-09T18:30:00' }],
    ['no seats', { seatCodes: [] }],
    ['a non-positive concession quantity', { combos: [{ name: 'Bắp', quantity: 0 }] }],
    ['missing QR verification data', { verificationToken: undefined }],
  ])('rejects a ticket with %s', async (_, invalidFields) => {
    await expect(buildTicketEmail({ ...ticket, ...invalidFields })).rejects.toThrow();
  });
});
