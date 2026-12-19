import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import knexConfig from '../knexfile.js';
import { app } from '../src/app.js';

describe('Notification API Security Hardening (K3.3)', () => {
  it('enforces statement_timeout = 5000 on PostgreSQL connections', () => {
    expect(typeof knexConfig.production.pool.afterCreate).toBe('function');
    const mockConn = { query: vi.fn((_sql, cb) => cb(null)) };
    const done = vi.fn();
    knexConfig.production.pool.afterCreate(mockConn, done);
    expect(mockConn.query).toHaveBeenCalledWith(
      expect.stringContaining('statement_timeout = 5000'),
      expect.any(Function)
    );
    expect(done).toHaveBeenCalledWith(null, mockConn);
  });

  it('denies unknown CORS origins with 403 ORIGIN_DENIED instead of 500', async () => {
    const res = await request(app)
      .get('/health')
      .set('Origin', 'https://attacker.example');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_DENIED');
  });

  it('rejects oversized (> 64kb) JSON payloads with 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post('/api/v1/notifications/send-ticket')
      .set('Content-Type', 'application/json')
      .send({ data: 'x'.repeat(70 * 1024) });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
