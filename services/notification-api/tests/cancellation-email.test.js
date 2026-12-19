import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app.js';
import { buildCancellationEmail } from '../src/cancellations/email.js';
import { env } from '../src/config/env.js';
import { mailer } from '../src/config/mailer.js';

vi.mock('../src/config/mailer.js', () => ({ mailer: { sendMail: vi.fn() } }));

const url = '/api/v1/notifications/send-cancellation';
const basePayload = {
  bookingId: 'b0000000-0000-4000-8000-000000000002',
  bookingCode: 'CIN-CAN-001',
  recipientEmail: 'guest@example.test',
  customerName: 'Trần Hoài Bảo Khang',
  cinemaName: 'CinemaHub Q1',
  movieTitle: 'Mưa Đỏ',
  roomName: 'Phòng 03',
  showtimeStartsAt: '2026-12-20T12:30:00Z',
  seatCodes: ['B4', 'B5'],
  totalAmountVnd: 190000,
  refundAmountVnd: 190000,
  refundPercentage: 100,
  cancelledAt: '2026-12-18T08:15:00Z',
  reason: 'Thay đổi lịch cá nhân',
};

function postCancellation(payload = basePayload) {
  return request(app)
    .post(url)
    .set('X-Internal-Api-Key', env.INTERNAL_API_KEY)
    .send(payload);
}

describe('buildCancellationEmail', () => {
  it('renders responsive Vietnamese HTML, plain text, VND currency, VN time, and inline logo', () => {
    const { recipientEmail, bookingId: _, ...details } = basePayload;
    const message = buildCancellationEmail({ ...details, customerEmail: recipientEmail });

    expect(message.subject).toBe('Xác nhận hủy vé & hoàn tiền Cinema Booking');
    expect(message.html).toContain('@media screen and (max-width: 480px)');
    expect(message.html).toContain('CIN-CAN-001');
    expect(message.html).toContain('19:30 · 20/12/2026');
    expect(message.html).toContain('15:15 · 18/12/2026');
    expect(message.html).toContain('B4, B5');
    expect(message.html).toContain('190.000');
    expect(message.html).toContain('100%');
    expect(message.html).toContain('Đã xác nhận hoàn tiền');
    expect(message.html).toContain('Thay đổi lịch cá nhân');
    expect(message.text).toContain('CIN-CAN-001');
    expect(message.text).toContain('190.000');
    expect(message.text).toContain('100%');
    expect(message.attachments).toHaveLength(1);
    expect(message.attachments[0]).toMatchObject({
      filename: 'cinema-logo.png',
      contentType: 'image/png',
    });
    expect(message.html).toContain(`src="cid:${message.attachments[0].cid}"`);
  });

  it('escapes XSS payloads in user-supplied fields and preserves safe line breaks', () => {
    const { recipientEmail, bookingId: _, ...details } = basePayload;
    const message = buildCancellationEmail({
      ...details,
      customerEmail: recipientEmail,
      customerName: 'Lan <script>alert(1)</script> & Mai',
      reason: 'Lý do 1\n<img src=x onerror=alert(2)>',
      movieTitle: 'Phim "Hot" <b>2026</b>',
    });

    expect(message.html).toContain('Lan &lt;script&gt;alert(1)&lt;/script&gt; &amp; Mai');
    expect(message.html).toContain('Lý do 1<br>&lt;img src=x onerror=alert(2)&gt;');
    expect(message.html).toContain('Phim &quot;Hot&quot; &lt;b&gt;2026&lt;/b&gt;');
    expect(message.html).not.toContain('<script>');
    expect(message.html).not.toContain('<img src=x');
  });

  it('renders partial 50% refund details accurately', () => {
    const { recipientEmail, bookingId: _, ...details } = basePayload;
    const message = buildCancellationEmail({
      ...details,
      customerEmail: recipientEmail,
      totalAmountVnd: 200000,
      refundAmountVnd: 100000,
      refundPercentage: 50,
    });

    expect(message.html).toContain('200.000');
    expect(message.html).toContain('100.000');
    expect(message.html).toContain('50%');
    expect(message.html).toContain('Đã xác nhận hoàn tiền');
  });

  it('handles zero-amount refund and omitted optional fields', () => {
    const message = buildCancellationEmail({
      bookingCode: 'CIN-MIN-01',
      cinemaName: 'CinemaHub',
      movieTitle: 'Địa Đạo',
      roomName: 'Phòng 01',
      showtimeStartsAt: '2026-12-21T13:00:00Z',
      seatCodes: ['A1'],
      totalAmountVnd: 95000,
      refundAmountVnd: 0,
      refundPercentage: 0,
      cancelledAt: '2026-12-18T10:00:00Z',
      customerName: null,
      customerEmail: 'guest@example.test',
      reason: null,
    });

    expect(message.html).toContain('Đã hủy vé (không hoàn tiền)');
    expect(message.html).toContain('Đơn đặt vé đã được hủy theo chính sách hiện hành.');
    expect(message.html).not.toContain('Lý do hủy');
    expect(message.html).not.toContain('Khách hàng');
  });
});

describe('POST /api/v1/notifications/send-cancellation', () => {
  beforeEach(() => {
    mailer.sendMail.mockReset().mockResolvedValue({ messageId: '<cancel@example.test>' });
  });

  it('sends the cancellation & refund email and returns messageId', async () => {
    const res = await postCancellation();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { messageId: '<cancel@example.test>' } });
    expect(mailer.sendMail).toHaveBeenCalledOnce();
    const [message] = mailer.sendMail.mock.calls[0];
    expect(message.from).toBe(env.SMTP_FROM);
    expect(message.to).toBe(basePayload.recipientEmail);
    expect(message.subject).toBe('Xác nhận hủy vé & hoàn tiền Cinema Booking');
    expect(message.html).toContain('CIN-CAN-001');
    expect(message.attachments.map(({ filename }) => filename)).toEqual(['cinema-logo.png']);
  });

  it.each([{}, { 'X-Internal-Api-Key': 'incorrect' }])('denies unauthorized requests (%o)', async (headers) => {
    const res = await request(app).post(url).set(headers).send(basePayload);

    expect(res.status).toBe(401);
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid recipientEmail', { recipientEmail: 'not-an-email' }],
    ['invalid bookingId', { bookingId: 'not-a-uuid' }],
    ['negative refundAmountVnd', { refundAmountVnd: -5000 }],
    ['refundPercentage over 100', { refundPercentage: 150 }],
    ['negative totalAmountVnd', { totalAmountVnd: -1 }],
    ['empty seatCodes', { seatCodes: [] }],
    ['missing cancelledAt', { cancelledAt: undefined }],
    ['unknown extra field (strictObject)', { unexpectedField: 'x' }],
  ])('rejects invalid cancellation payload (%s)', async (_, overrides) => {
    const res = await postCancellation({ ...basePayload, ...overrides });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CANCELLATION');
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it('returns 502 without leaking SMTP error details when mail delivery fails', async () => {
    mailer.sendMail.mockRejectedValueOnce(new Error('SMTP secret provider details'));

    const res = await postCancellation();

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('CANCELLATION_SEND_FAILED');
    expect(res.text).not.toContain('SMTP secret provider details');
  });
});
