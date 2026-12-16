import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import knexConfig from '../knexfile.js';
import { env } from '../src/config/env.js';
import { getRefreshCookieOptions } from '../src/auth/tokens.js';
import { verifyCookieOrigin } from '../src/middlewares/security.js';
import { createApp } from '../src/app.js';

describe('Core API Security Hardening Audit (K3.3)', () => {
  afterEach(() => {
    env.REFRESH_COOKIE_SAME_SITE = 'strict';
    vi.restoreAllMocks();
  });

  it('rejects disallowed CORS origins with 403 ORIGIN_DENIED', async () => {
    const app = createApp({ enableRateLimit: false });
    const res = await request(app)
      .get('/health')
      .set('Origin', 'https://evil-attacker.example');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_DENIED');
  });

  it('allows whitelisted CORS origins cleanly and enforces verifyCookieOrigin CSRF protection', () => {
    const nextDenied = vi.fn();
    verifyCookieOrigin(
      { get: (h) => (h === 'origin' ? 'https://malicious.example' : undefined) },
      {},
      nextDenied
    );
    expect(nextDenied.mock.calls[0][0]).toMatchObject({ status: 403, code: 'ORIGIN_DENIED' });

    const nextBadReferer = vi.fn();
    verifyCookieOrigin(
      { get: (h) => (h === 'referer' ? 'https://evil.example/steal' : undefined) },
      {},
      nextBadReferer
    );
    expect(nextBadReferer.mock.calls[0][0]).toMatchObject({ status: 403, code: 'ORIGIN_DENIED' });

    const nextAllowed = vi.fn();
    verifyCookieOrigin(
      { get: (h) => (h === 'origin' ? 'http://localhost:5173' : undefined) },
      {},
      nextAllowed
    );
    expect(nextAllowed).toHaveBeenCalledWith();
  });

  it('configures statement_timeout = 5000 on database connections and honors REFRESH_COOKIE_SAME_SITE', () => {
    expect(typeof knexConfig.production.pool.afterCreate).toBe('function');
    const mockConn = { query: vi.fn((_sql, cb) => cb(null)) };
    const done = vi.fn();
    knexConfig.production.pool.afterCreate(mockConn, done);
    expect(mockConn.query).toHaveBeenCalledWith(
      expect.stringContaining('statement_timeout = 5000'),
      expect.any(Function)
    );
    expect(done).toHaveBeenCalledWith(null, mockConn);

    expect(getRefreshCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
    });

    env.REFRESH_COOKIE_SAME_SITE = 'none';
    expect(getRefreshCookieOptions()).toMatchObject({
      sameSite: 'none',
      secure: true,
    });
  });

  it('enforces 64kb JSON payload limit and hides sensitive headers in Cache-Control: no-store routes', async () => {
    const app = createApp({ enableRateLimit: false });

    const oversized = await request(app)
      .post('/api/v1/bookings/lookup')
      .set('Content-Type', 'application/json')
      .send({ bookingCode: 'A'.repeat(70 * 1024) });
    expect(oversized.status).toBe(413);
    expect(oversized.body.error.code).toBe('PAYLOAD_TOO_LARGE');

    const badValidation = await request(app)
      .post('/api/v1/bookings')
      .send({});
    expect(badValidation.status).toBe(422);
    expect(badValidation.headers['cache-control']).toBe('no-store');
  });
});
