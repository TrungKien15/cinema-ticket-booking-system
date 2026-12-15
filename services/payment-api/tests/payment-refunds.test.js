import { randomUUID } from 'node:crypto';
import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/config/db.js';
import { paymentHeaders, serviceTokenPublicKey } from './fixtures/service-token.js';

const basePath = '/api/v1/payments';
const amountVnd = 100_000;
const refundPath = (transactionCode) => `${basePath}/${transactionCode}/refunds`;

function refundBody(overrides = {}) {
  return {
    refundRequestId: randomUUID(),
    amountVnd,
    ...overrides,
  };
}

async function submitRefund(api, transactionCode, body) {
  return api
    .post(refundPath(transactionCode))
    .set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_REFUND))
    .send(body);
}

async function createSucceededPayment(api) {
  const intentResponse = await api
    .post(`${basePath}/create-intent`)
    .set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_INTENT))
    .send({ bookingId: randomUUID(), amountVnd });
  expect(intentResponse.status).toBe(201);
  const intent = intentResponse.body.data;

  const attemptResponse = await api
    .post(`${basePath}/${intent.transactionCode}/attempts`)
    .set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT))
    .send({ attemptId: randomUUID(), method: 'card', outcome: 'succeeded' });
  expect(attemptResponse.status).toBe(201);

  return intent;
}

describe('payment refund HTTP contract', () => {
  const api = request(createApp({ serviceTokenPublicKey }));

  it('requires an internal API key', async () => {
    const response = await api.post(refundPath(randomUUID())).send(refundBody());
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a service token without payments:refunds:write scope', async () => {
    const response = await api
      .post(refundPath(randomUUID()))
      .set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT))
      .send(refundBody());
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('INSUFFICIENT_SERVICE_SCOPE');
  });

  it.each([
    ['invalid transaction code', () => 'not-a-uuid', refundBody()],
    ['invalid refundRequestId', randomUUID, refundBody({ refundRequestId: 'invalid' })],
    ['non-positive amountVnd', randomUUID, refundBody({ amountVnd: 0 })],
    ['blank reason', randomUUID, refundBody({ reason: '   ' })],
    ['extra unknown body field', randomUUID, refundBody({ bookingId: randomUUID() })],
  ])('rejects %s before opening a database transaction', async (_case, transactionCode, body) => {
    const response = await submitRefund(api, transactionCode(), body);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('documents the authenticated refund route and responses in OpenAPI', async () => {
    const response = await api.get('/openapi.json');
    const operation = response.body.paths['/payments/{transactionCode}/refunds']?.post;

    expect(response.status).toBe(200);
    expect(operation.security).toEqual([{ InternalApiKey: [], CoreServiceToken: [] }]);
    expect(operation.parameters).toContainEqual(
      expect.objectContaining({ name: 'transactionCode', in: 'path', required: true })
    );
    expect(operation.responses).toHaveProperty('200');
    expect(operation.responses).toHaveProperty('201');
    expect(operation.responses).toHaveProperty('404');
    expect(operation.responses).toHaveProperty('409');
  });

  it('enforces the 30 requests/minute route rate limit across versioned and unversioned paths', async () => {
    const client = request(createApp({ serviceTokenPublicKey }));
    const targetId = randomUUID();

    for (let i = 0; i < 30; i += 1) {
      expect((await client.post(refundPath(targetId))).status).toBe(401);
    }

    const limited = await client.post(`/payments/${targetId}/refunds`);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});

describe.skipIf(!process.env.PAYMENT_DATABASE_TEST_URL)('payment refunds in PostgreSQL', () => {
  const api = request(createApp({ serviceTokenPublicKey }));

  beforeAll(async () => {
    await db.migrate.latest();
  });

  afterAll(async () => db.destroy());

  it('processes a full refund (100%) and updates payments, refund_requests, and payment_transactions', async () => {
    const intent = await createSucceededPayment(api);
    const body = refundBody({ reason: 'Khách hủy vé trước 24 giờ' });

    const response = await submitRefund(api, intent.transactionCode, body);
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      refundRequestId: body.refundRequestId.toLowerCase(),
      transactionCode: intent.transactionCode,
      bookingId: intent.bookingId,
      amountVnd,
      status: 'succeeded',
      reason: 'Khách hủy vé trước 24 giờ',
    });
    expect(response.body.data.refundId).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(response.body.data.refundedAt).toISOString()).toBe(response.body.data.refundedAt);

    const payment = await db('payments').where({ id: intent.transactionCode }).first();
    expect(payment.status).toBe('refunded');

    const refundRows = await db('refund_requests').where({ payment_id: intent.transactionCode });
    expect(refundRows).toHaveLength(1);
    expect(refundRows[0]).toMatchObject({
      id: response.body.data.refundId,
      refund_request_id: body.refundRequestId.toLowerCase(),
      amount_vnd: amountVnd,
      status: 'succeeded',
      reason: 'Khách hủy vé trước 24 giờ',
    });

    const txRows = await db('payment_transactions').where({
      payment_id: intent.transactionCode,
      kind: 'refund',
    });
    expect(txRows).toHaveLength(1);
    expect(txRows[0]).toMatchObject({ status: 'succeeded', amount_vnd: amountVnd });
  });

  it('processes a partial refund (50%) and stores the exact refunded amount', async () => {
    const intent = await createSucceededPayment(api);
    const body = refundBody({ amountVnd: 50_000, reason: 'Hủy vé trước suất chiếu từ 2 đến 24 giờ' });

    const response = await submitRefund(api, intent.transactionCode, body);
    expect(response.status).toBe(201);
    expect(response.body.data.amountVnd).toBe(50_000);

    const tx = await db('payment_transactions')
      .where({ payment_id: intent.transactionCode, kind: 'refund' })
      .first();
    expect(tx.amount_vnd).toBe(50_000);
  });

  it('is idempotent for matching refundRequestId retries and returns 409 on payload conflict', async () => {
    const intent = await createSucceededPayment(api);
    const body = refundBody({ amountVnd: 50_000, reason: 'Đổi lịch' });

    const first = await submitRefund(api, intent.transactionCode, body);
    expect(first.status).toBe(201);

    const retry = await submitRefund(api, intent.transactionCode, {
      ...body,
      refundRequestId: body.refundRequestId.toUpperCase(),
    });
    expect(retry.status).toBe(200);
    expect(retry.body).toEqual(first.body);
    expect(await db('refund_requests').where({ payment_id: intent.transactionCode })).toHaveLength(1);

    for (const conflictingBody of [
      { ...body, amountVnd: 100_000 },
      { ...body, reason: 'Lý do khác' },
    ]) {
      const conflict = await submitRefund(api, intent.transactionCode, conflictingBody);
      expect(conflict.status).toBe(409);
      expect(conflict.body.error.code).toBe('REFUND_REQUEST_CONFLICT');
    }
  });

  it('rejects refunding a pending payment, already refunded payment, over-amount, and unknown transactionCode', async () => {
    const pendingRes = await api
      .post(`${basePath}/create-intent`)
      .set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_INTENT))
      .send({ bookingId: randomUUID(), amountVnd });
    expect(pendingRes.status).toBe(201);

    const pendingRefund = await submitRefund(api, pendingRes.body.data.transactionCode, refundBody());
    expect(pendingRefund.status).toBe(409);
    expect(pendingRefund.body.error.code).toBe('PAYMENT_NOT_REFUNDABLE');

    const succeededIntent = await createSucceededPayment(api);
    const overAmount = await submitRefund(
      api,
      succeededIntent.transactionCode,
      refundBody({ amountVnd: amountVnd + 1 })
    );
    expect(overAmount.status).toBe(409);
    expect(overAmount.body.error.code).toBe('REFUND_AMOUNT_EXCEEDS_PAYMENT');

    const firstRefund = await submitRefund(api, succeededIntent.transactionCode, refundBody());
    expect(firstRefund.status).toBe(201);

    const duplicateRefund = await submitRefund(api, succeededIntent.transactionCode, refundBody());
    expect(duplicateRefund.status).toBe(409);
    expect(duplicateRefund.body.error.code).toBe('PAYMENT_ALREADY_REFUNDED');

    const unknownRefund = await submitRefund(api, randomUUID(), refundBody());
    expect(unknownRefund.status).toBe(404);
    expect(unknownRefund.body.error.code).toBe('PAYMENT_INTENT_NOT_FOUND');
  });

  it('handles concurrent duplicate and competing refund requests and enforces DB uniqueness', async () => {
    const intent = await createSucceededPayment(api);
    const sharedBody = refundBody();

    const [a, b] = await Promise.all([
      submitRefund(api, intent.transactionCode, sharedBody),
      submitRefund(api, intent.transactionCode, sharedBody),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body).toEqual(b.body);

    const intent2 = await createSucceededPayment(api);
    const [r1, r2] = await Promise.all([
      submitRefund(api, intent2.transactionCode, refundBody()),
      submitRefund(api, intent2.transactionCode, refundBody()),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    expect([r1, r2].find((res) => res.status === 409).body.error.code).toBe('PAYMENT_ALREADY_REFUNDED');

    await expect(
      db('payment_transactions').insert({
        payment_id: intent2.transactionCode,
        kind: 'refund',
        status: 'succeeded',
        amount_vnd: amountVnd,
      })
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'payment_transactions_successful_refund_unique',
    });
  });
});
