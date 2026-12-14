import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { mailer } from '../src/config/mailer.js';

vi.mock('../src/config/mailer.js', () => ({ mailer: { sendMail: vi.fn() } }));

const url = '/api/v1/notifications/send-ticket';
const ticket = {
  bookingId: 'b0000000-0000-4000-8000-000000000001',
  bookingCode: 'CIN-TEST-001',
  recipientEmail: 'guest@example.test',
  verificationToken: 'cinema-test-token',
  cinemaName: 'CinemaHub',
  movieTitle: 'Mưa Đỏ',
  roomName: 'Phòng 02',
  showtimeStartsAt: '2026-12-14T12:30:00Z',
  seatCodes: ['A1'],
  combos: [{ name: 'Combo bắp nước', quantity: 2 }],
  customerName: 'Lan & Mai',
  notes: '<b>Ít đá</b>',
};

function postTicket(payload) {
  return request(app).post(url).set('X-Internal-Api-Key', env.INTERNAL_API_KEY).send(payload);
}

describe('POST /api/v1/notifications/send-ticket', () => {
  beforeEach(() => {
    mailer.sendMail.mockReset().mockResolvedValue({ messageId: '<ticket@example.test>' });
  });

  it('sends the rendered ticket with its inline logo and QR to the recipient', async () => {
    const res = await postTicket(ticket);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { messageId: '<ticket@example.test>' } });
    expect(mailer.sendMail).toHaveBeenCalledOnce();
    const [message] = mailer.sendMail.mock.calls[0];
    expect(message.to).toBe(ticket.recipientEmail);
    expect(message.from).toBe(env.SMTP_FROM);
    expect(message.html).toContain('19:30 · 14/12/2026');
    expect(message.html).toContain('2 × Combo bắp nước');
    expect(message.html).toContain('Lan &amp; Mai');
    expect(message.html).toContain('&lt;b&gt;Ít đá&lt;/b&gt;');
    expect(message.attachments.map(({ filename }) => filename)).toEqual(['cinema-logo.png', 'ticket-qr.png']);
  });

  it.each([{}, { 'X-Internal-Api-Key': 'incorrect' }])('denies an unauthorized request (%o)', async (headers) => {
    const res = await request(app).post(url).set(headers).send(ticket);

    expect(res.status).toBe(401);
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it.each([
    { recipientEmail: 'not-an-email' },
    { verificationToken: undefined },
    { verificationToken: 'a'.repeat(513) },
    { seatCodes: [] },
  ])('rejects invalid ticket data (%o)', async (overrides) => {
    const res = await postTicket({ ...ticket, ...overrides });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_TICKET');
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it('reports unavailable SMTP without exposing provider error details', async () => {
    mailer.sendMail.mockRejectedValueOnce(new Error('SMTP provider details'));

    const res = await postTicket(ticket);

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('TICKET_SEND_FAILED');
    expect(res.text).not.toContain('SMTP provider details');
  });
});
