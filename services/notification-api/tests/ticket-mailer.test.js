import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildTicketEmail } from '../src/tickets/email.js';

const mailpitHttpPort = process.env.MAILPIT_TEST_HTTP_PORT;
const sender = 'notifications@cinema.test';
const ticket = {
  bookingCode: 'CIN-MAILER-TEST',
  verificationToken: 'ticket-test_24',
  cinemaName: 'CinemaHub Nguyễn Văn Cừ',
  movieTitle: 'Mưa Đỏ',
  roomName: 'Phòng 02',
  showtimeStartsAt: '2026-12-14T12:30:00Z',
  seatCodes: ['D05', 'D06'],
  combos: [{ name: 'Combo bắp nước', quantity: 2 }],
  notes: '<b>Ít đá</b>',
};

async function loadMailer(port) {
  vi.resetModules();
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String(port));
  const { mailer } = await import('../src/config/mailer.js');
  return mailer;
}

async function getMailpitResource(path) {
  const response = await fetch(`http://127.0.0.1:${mailpitHttpPort}/api/v1/${path}`, {
    signal: AbortSignal.timeout(2000),
  });
  expect(response.status).toBe(200);
  return response;
}

describe('Notification SMTP transport', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.skipIf(!mailpitHttpPort)('delivers a complete ticket and intact inline images to Mailpit', async () => {
    const mailer = await loadMailer(process.env.MAILPIT_TEST_SMTP_PORT ?? 1025);
    const recipient = `kh24-${randomUUID()}@cinema.test`;
    const ticketEmail = await buildTicketEmail(ticket);
    const delivery = await mailer.sendMail({ ...ticketEmail, from: sender, to: recipient });

    expect(delivery.accepted).toEqual([recipient]);
    expect(delivery.rejected).toEqual([]);

    const query = new URLSearchParams({ query: `to:${recipient}` });
    let storedMessages;
    await expect.poll(async () => {
      const response = await getMailpitResource(`search?${query}`);
      ({ messages: storedMessages } = await response.json());
      return storedMessages.length;
    }, { timeout: 3000 }).toBe(1);

    const { ID: id } = storedMessages[0];
    const message = await (await getMailpitResource(`message/${id}`)).json();
    expect(message.MessageID).toBe(delivery.messageId.replace(/^<|>$/g, ''));
    expect(message.From.Address).toBe(sender);
    expect(message.To.map(({ Address }) => Address)).toEqual([recipient]);
    expect(message.Subject).toBe(ticketEmail.subject);
    expect(message.Text).toContain('Ghế: D05, D06');
    expect(message.HTML).toContain('19:30 · 14/12/2026');
    expect(message.HTML).toContain('2 × Combo bắp nước');
    expect(message.HTML).toContain('&lt;b&gt;Ít đá&lt;/b&gt;');
    expect(message.Inline).toHaveLength(ticketEmail.attachments.length);

    for (const attachment of ticketEmail.attachments) {
      const part = message.Inline.find(({ ContentID }) => ContentID === attachment.cid);
      expect(part).toMatchObject({ FileName: attachment.filename, ContentType: 'image/png' });
      expect(message.HTML).toContain(`cid:${attachment.cid}`);
      const response = await getMailpitResource(`message/${id}/part/${part.PartID}`);
      expect(Buffer.from(await response.arrayBuffer())).toEqual(attachment.content);
    }
  });

  it('rejects a send when the SMTP server returns a temporary failure', async () => {
    const server = createServer((socket) => socket.end('421 SMTP temporarily unavailable\r\n'));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const mailer = await loadMailer(server.address().port);
      const ticketEmail = await buildTicketEmail(ticket);

      await expect(mailer.sendMail({
        ...ticketEmail, from: sender, to: 'kh24-rejected@cinema.test',
      })).rejects.toMatchObject({ responseCode: 421 });
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
  });

  it('uses Mailtrap Sandbox HTTPS API (port 443) with inline QR attachments when configured', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ success: true, message_ids: ['mt-msg-001'] }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    vi.stubEnv('MAILTRAP_API_TOKEN', 'mt_test_token_123');
    vi.stubEnv('MAILTRAP_SANDBOX_ID', '5111965');

    const { mailer } = await import('../src/config/mailer.js');
    const ticketEmail = await buildTicketEmail(ticket);
    const result = await mailer.sendMail({ ...ticketEmail, from: sender, to: 'kh24-cloud@cinema.test' });

    expect(result).toEqual({
      messageId: '<mt-msg-001@sandbox.mailtrap.io>',
      accepted: ['kh24-cloud@cinema.test'],
      rejected: [],
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://sandbox.api.mailtrap.io/api/send/5111965');
    expect(options.headers.Authorization).toBe('Bearer mt_test_token_123');
    const body = JSON.parse(options.body);
    expect(body.from).toEqual({ email: sender, name: 'Cinema Booking' });
    expect(body.to).toEqual([{ email: 'kh24-cloud@cinema.test' }]);
    expect(body.attachments).toHaveLength(2);
    expect(body.attachments[1]).toMatchObject({
      filename: 'ticket-qr.png',
      type: 'image/png',
      disposition: 'inline',
      content_id: ticketEmail.attachments[1].cid,
    });
  });
});
