import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('Notification API - Health Check', () => {
  it('GET /health returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.body).toHaveProperty('service', 'notification-api');
  });

  it('GET /openapi.json returns OpenAPI 3.1 spec for all notification routes with gzip compression', async () => {
    const res = await request(app).get('/openapi.json').set('Accept-Encoding', 'gzip');
    expect(res.status).toBe(200);
    expect(res.headers['content-encoding']).toBe('gzip');
    expect(res.body.openapi).toBe('3.1.0');
    expect(Object.keys(res.body.paths)).toEqual([
      '/notifications/send-ticket',
      '/notifications/verify-email',
      '/notifications/send-cancellation',
      '/notifications/reset-password',
    ]);
  });
});
