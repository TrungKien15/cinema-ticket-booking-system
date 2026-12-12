import { randomUUID } from 'node:crypto';
import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { paymentHeaders, serviceTokenPublicKey } from './fixtures/service-token.js';

const path = '/api/v1/payments/create-intent';
const amountVnd = 95000;
const app = createApp({ serviceTokenPublicKey });

async function createIntent(bookingId, amount = amountVnd) {
  return request(app).post(path).set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_INTENT))
    .send({ bookingId, amountVnd: amount });
}

describe('POST /payments/create-intent HTTP boundary', () => {
  it('requires the internal API key', async () => {
    const response = await request(app).post(path).send({ bookingId: randomUUID(), amountVnd });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it.each(['wrong', 'x'.repeat(env.INTERNAL_API_KEY.length)])('rejects a wrong API key', async (key) => {
    const response = await request(app).post(path).set('X-Internal-Api-Key', key)
      .send({ bookingId: randomUUID(), amountVnd });

    expect(response.status).toBe(401);
  });

  it('rejects invalid request data', async () => {
    const response = await createIntent('not-a-booking-id', 0);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('reports invalid JSON without exposing parser details', async () => {
    const response = await request(app).post(path).set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_INTENT))
      .type('json').send('{"input":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('rejects a request body over 16 KiB', async () => {
    const response = await request(app).post(path).set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_INTENT))
      .send({ bookingId: randomUUID(), amountVnd, padding: 'a'.repeat(16 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('serves the OpenAPI 3.1 contract for the internal route', async () => {
    const response = await request(app).get('/openapi.json');
    const operation = response.body.paths?.['/payments/create-intent']?.post;

    expect(response.status).toBe(200);
    expect(response.body.openapi).toMatch(/^3\.1\./);
    expect(response.body.servers).toContainEqual({ url: '/api/v1' });
    expect(operation.security).toEqual([{ InternalApiKey: [], CoreServiceToken: [] }]);
    expect(operation.requestBody.content['application/json'].schema).toMatchObject({
      required: ['bookingId', 'amountVnd'],
    });
    expect(operation.responses).toHaveProperty('201');
    expect(operation.responses).toHaveProperty('429');
  });

  it('preserves the request ID supplied by Core', async () => {
    const response = await request(app).post(path).set('X-Request-Id', 'core-42');

    expect(response.status).toBe(401);
    expect(response.headers['x-request-id']).toBe('core-42');
  });

  it('shares the route limit across both paths before checking credentials', async () => {
    const client = request(createApp());

    for (let i = 0; i < 30; i++) {
      expect((await client.post(path)).status).toBe(401);
    }

    const response = await client.post('/payments/create-intent');
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('RATE_LIMITED');
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect((await client.get('/health')).status).toBe(200);
  });

  it('applies the global limit to requests outside the payments route', async () => {
    const client = request(createApp());

    for (let i = 0; i < 300; i++) {
      expect((await client.get('/health')).status).toBe(200);
    }

    expect((await client.get('/openapi.json')).status).toBe(429);
  });
});

describe.skipIf(!process.env.PAYMENT_DATABASE_TEST_URL)('Payment intents in PostgreSQL', () => {
  beforeAll(async () => {
    await db.migrate.latest();
  });

  afterAll(async () => db.destroy());

  it('creates an intent with a 15-minute expiry and only the public DTO fields', async () => {
    const bookingId = randomUUID();
    const response = await createIntent(bookingId);
    const payment = await db('payments').where({ booking_id: bookingId }).first();

    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      success: true,
      data: {
        bookingId,
        transactionCode: payment.id,
        amountVnd,
        status: 'pending',
        expiresAt: payment.expires_at.toISOString(),
      },
    });
    expect(payment.expires_at - payment.created_at).toBe(15 * 60 * 1000);
  });

  it('returns one intent for parallel requests with the same booking and amount', async () => {
    const bookingId = randomUUID();
    const responses = await Promise.all(Array.from({ length: 4 }, () => createIntent(bookingId)));
    const payments = await db('payments').where({ booking_id: bookingId });

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 200, 200, 201]);
    expect(payments).toHaveLength(1);
    for (const response of responses) {
      expect(response.body.data.transactionCode).toBe(payments[0].id);
      expect(response.body.data.expiresAt).toBe(payments[0].expires_at.toISOString());
    }
  });

  it('rejects a changed amount for the same booking without updating the payment', async () => {
    const bookingId = randomUUID();
    expect((await createIntent(bookingId)).status).toBe(201);

    const response = await createIntent(bookingId, amountVnd + 1000);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PAYMENT_INTENT_CONFLICT');
    expect(await db('payments').where({ booking_id: bookingId }).first('amount_vnd')).toEqual({
      amount_vnd: amountVnd,
    });
  });

  it('does not revive expired bookings or give them a later deadline', async () => {
    const bookingId = randomUUID();
    await db('payments').insert({
      booking_id: bookingId,
      amount_vnd: amountVnd,
      created_at: db.raw("now() - interval '16 minutes'"),
      expires_at: db.raw("now() - interval '1 minute'"),
    });

    const response = await createIntent(bookingId);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PAYMENT_INTENT_CONFLICT');
  });
});
