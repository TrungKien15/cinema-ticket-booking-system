import { buildEmailVerificationUrl } from '@cinema/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { mailer } from '../src/config/mailer.js';

vi.mock('../src/config/mailer.js', () => ({ mailer: { sendMail: vi.fn() } }));

const path = '/api/v1/notifications/verify-email';
const token = 'a'.repeat(64);
const payload = {
  email: 'kh31@example.test',
  fullName: 'Lan & Mai <b>Khách thử</b>',
  verifyUrl: buildEmailVerificationUrl(env.CLIENT_URL, token),
};

function postNotification(overrides = {}) {
  return request(app).post(path).set('X-Internal-Api-Key', env.INTERNAL_API_KEY)
    .send({ ...payload, ...overrides });
}

describe('POST /api/v1/notifications/verify-email', () => {
  beforeEach(() => {
    mailer.sendMail.mockReset().mockResolvedValue({ messageId: '<verification@example.test>' });
  });

  it('sends a Vietnamese email with the frontend link and plain-text fallback', async () => {
    const response = await postNotification();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { messageId: '<verification@example.test>' } });
    expect(response.text).not.toContain(token);
    expect(mailer.sendMail).toHaveBeenCalledOnce();
    const [message] = mailer.sendMail.mock.calls[0];
    expect(message).toMatchObject({
      from: env.SMTP_FROM,
      to: payload.email,
      subject: 'Xác thực tài khoản Cinema Booking',
    });
    expect(message.html).toContain(`href="${payload.verifyUrl}"`);
    expect(message.html).toContain('Lan &amp; Mai &lt;b&gt;Khách thử&lt;/b&gt;');
    expect(message.html).not.toContain('<b>Khách thử</b>');
    expect(message.text).toContain(payload.verifyUrl);
    expect(message.text).toContain('24 giờ');
  });

  it.each([{}, { 'X-Internal-Api-Key': 'incorrect' }])('denies requests with invalid credentials (%o)', async (headers) => {
    const response = await request(app).post(path).set(headers).send(payload);
    expect(response.status).toBe(401);
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid address', { email: 'invalid' }],
    ['missing name', { fullName: undefined }],
    ['missing token', { verifyUrl: new URL(payload.verifyUrl).origin + '/verify-email' }],
    ['malformed token', { verifyUrl: buildEmailVerificationUrl(env.CLIENT_URL, 'short') }],
    ['another frontend', { verifyUrl: buildEmailVerificationUrl('https://outside.example.test', token) }],
    ['another path', { verifyUrl: payload.verifyUrl.replace('/verify-email?', '/login?') }],
    ['additional query parameters', { verifyUrl: `${payload.verifyUrl}&preview=1` }],
  ])('rejects a request with %s', async (_, overrides) => {
    const response = await postNotification(overrides);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_VERIFICATION_EMAIL');
    expect(response.text).not.toContain(token);
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it('handles SMTP failures without exposing details', async () => {
    mailer.sendMail.mockRejectedValueOnce(new Error('SMTP provider details'));

    const response = await postNotification();

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('VERIFICATION_EMAIL_SEND_FAILED');
    expect(response.text).not.toContain('SMTP provider details');
  });
});
