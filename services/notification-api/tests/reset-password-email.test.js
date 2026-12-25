import { buildPasswordResetUrl } from '@cinema/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { mailer } from '../src/config/mailer.js';

vi.mock('../src/config/mailer.js', () => ({ mailer: { sendMail: vi.fn() } }));

const path = '/api/v1/notifications/reset-password';
const token = 'b'.repeat(64);
const payload = {
  email: 'reset@example.test',
  fullName: 'Lan & Mai <b>Khách thử</b>',
  resetUrl: buildPasswordResetUrl(env.CLIENT_URL, token),
};

function postNotification(overrides = {}) {
  return request(app)
    .post(path)
    .set('X-Internal-Api-Key', env.INTERNAL_API_KEY)
    .send({ ...payload, ...overrides });
}

describe('POST /api/v1/notifications/reset-password', () => {
  beforeEach(() => {
    mailer.sendMail.mockReset().mockResolvedValue({ messageId: '<reset@example.test>' });
  });

  it('sends a Vietnamese password reset email with the frontend link and plain-text fallback', async () => {
    const response = await postNotification();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { messageId: '<reset@example.test>' } });
    expect(response.text).not.toContain(token);
    expect(mailer.sendMail).toHaveBeenCalledOnce();
    const [message] = mailer.sendMail.mock.calls[0];
    expect(message).toMatchObject({
      from: env.SMTP_FROM,
      to: payload.email,
      subject: 'Đặt lại mật khẩu Cinema Booking',
    });
    expect(message.html).toContain(`href="${payload.resetUrl}"`);
    expect(message.html).toContain('Lan &amp; Mai &lt;b&gt;Khách thử&lt;/b&gt;');
    expect(message.html).not.toContain('<b>Khách thử</b>');
    expect(message.text).toContain(payload.resetUrl);
    expect(message.text).toContain('30 phút');
    expect(message.text).toContain('dùng một lần');
  });

  it.each([{}, { 'X-Internal-Api-Key': 'incorrect' }])('denies requests with invalid credentials (%o)', async (headers) => {
    const response = await request(app).post(path).set(headers).send(payload);
    expect(response.status).toBe(401);
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid address', { email: 'invalid' }],
    ['missing name', { fullName: undefined }],
    ['missing token', { resetUrl: new URL(payload.resetUrl).origin + '/reset-password' }],
    ['malformed token', { resetUrl: buildPasswordResetUrl(env.CLIENT_URL, 'short') }],
    ['uppercase hex token', { resetUrl: buildPasswordResetUrl(env.CLIENT_URL, 'B'.repeat(64)) }],
    ['another frontend', { resetUrl: buildPasswordResetUrl('https://outside.example.test', token) }],
    ['another path', { resetUrl: payload.resetUrl.replace('/reset-password?', '/verify-email?') }],
    ['additional query parameters', { resetUrl: `${payload.resetUrl}&preview=1` }],
    ['hash fragment', { resetUrl: `${payload.resetUrl}#section` }],
  ])('rejects a request with %s', async (_, overrides) => {
    const response = await postNotification(overrides);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_PASSWORD_RESET_EMAIL');
    expect(response.text).not.toContain(token);
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });

  it('handles mail delivery failures without exposing provider details', async () => {
    mailer.sendMail.mockRejectedValueOnce(new Error('SMTP provider details'));

    const response = await postNotification();

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('PASSWORD_RESET_EMAIL_SEND_FAILED');
    expect(response.text).not.toContain('SMTP provider details');
  });
});
