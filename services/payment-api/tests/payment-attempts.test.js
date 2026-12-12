import { randomUUID } from 'node:crypto';
import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/config/db.js';
import { paymentHeaders, serviceTokenPublicKey } from './fixtures/service-token.js';

const api = request(createApp({ serviceTokenPublicKey }));
const basePath = '/api/v1/payments';
const amountVnd = 95_000;
const path = (transactionCode) => `${basePath}/${transactionCode}/attempts`;

async function submitAttempt(transactionCode, body) {
  return api.post(path(transactionCode)).set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT)).send(body);
}

function attempt(outcome = 'succeeded', method = 'card') {
  return { attemptId: randomUUID(), method, outcome };
}

async function createIntent() {
  const response = await api.post(`${basePath}/create-intent`)
    .set(await paymentHeaders(PAYMENT_SERVICE_TOKEN.CREATE_INTENT))
    .send({ bookingId: randomUUID(), amountVnd });
  expect(response.status).toBe(201);
  return response.body.data;
}

describe('payment attempt HTTP contract', () => {
  it('requires an internal API key', async () => {
    expect((await api.post(path(randomUUID())).send(attempt())).status).toBe(401);
  });

  it.each([
    ['invalid transaction code', () => 'invalid', attempt()],
    ['invalid attempt ID', randomUUID, { ...attempt(), attemptId: 'invalid' }],
    ['unknown method', randomUUID, attempt('succeeded', 'cash')],
    ['unknown outcome', randomUUID, attempt('expired')],
    ['client-supplied amount', randomUUID, { ...attempt(), amountVnd: 1 }],
  ])('rejects %s before opening a database transaction', async (_case, transactionCode, body) => {
    const response = await submitAttempt(transactionCode(), body);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('documents the authenticated route and its path parameter in OpenAPI', async () => {
    const response = await api.get('/openapi.json');
    const operation = response.body.paths['/payments/{transactionCode}/attempts']?.post;

    expect(operation.security).toEqual([{ InternalApiKey: [], CoreServiceToken: [] }]);
    expect(operation.parameters).toContainEqual(expect.objectContaining({
      name: 'transactionCode', in: 'path', required: true,
    }));
    expect(operation.responses).toHaveProperty('201');
    expect(operation.responses).toHaveProperty('409');
  });
});

describe.skipIf(!process.env.PAYMENT_DATABASE_TEST_URL)('payment attempts in PostgreSQL', () => {
  beforeAll(async () => {
    await db.migrate.latest();
  });

  afterAll(async () => db.destroy());

  it('records distinct declines and lets the customer switch methods before the original deadline', async () => {
    const intent = await createIntent();
    const rejectedAttempt = attempt('insufficient_funds');
    const rejected = await submitAttempt(intent.transactionCode, rejectedAttempt);
    const declined = await submitAttempt(intent.transactionCode, attempt('failed', 'e_wallet'));

    expect(rejected.status).toBe(201);
    expect(rejected.body.data).toEqual({
      ...rejectedAttempt,
      transactionCode: intent.transactionCode,
      amountVnd,
      expiresAt: intent.expiresAt,
    });
    expect(declined.status).toBe(201);
    expect(declined.body.data.outcome).toBe('failed');
    expect(await db('payments').where({ id: intent.transactionCode }).first('status')).toEqual({
      status: 'pending',
    });

    const paid = await submitAttempt(intent.transactionCode, attempt('succeeded', 'bank_transfer'));
    expect(paid.status).toBe(201);
    expect(paid.headers['cache-control']).toBe('no-store');
    expect(paid.body.data).toMatchObject({ outcome: 'succeeded', expiresAt: intent.expiresAt, amountVnd });
    const payment = await db('payments').where({ id: intent.transactionCode }).first();
    expect(payment.status).toBe('succeeded');
    expect(payment.expires_at.toISOString()).toBe(intent.expiresAt);
    expect(await db('payment_transactions').where({ payment_id: intent.transactionCode }).select('status', 'failure_code'))
      .toEqual(expect.arrayContaining([
        { status: 'failed', failure_code: 'INSUFFICIENT_FUNDS' },
        { status: 'failed', failure_code: 'DECLINED' },
        { status: 'succeeded', failure_code: null },
      ]));

    const repeatedFailure = await submitAttempt(intent.transactionCode, rejectedAttempt);
    expect(repeatedFailure.status).toBe(200);
    expect(repeatedFailure.body).toEqual(rejected.body);
    expect(await db('payment_transactions').where({ payment_id: intent.transactionCode })).toHaveLength(3);
  });

  it('returns the saved result when the same attempt is sent concurrently', async () => {
    const { transactionCode } = await createIntent();
    const submitted = attempt();
    const responses = await Promise.all([
      submitAttempt(transactionCode, submitted),
      submitAttempt(transactionCode, submitted),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect(responses[0].body).toEqual(responses[1].body);
    const repeated = await submitAttempt(transactionCode, { ...submitted, attemptId: submitted.attemptId.toUpperCase() });
    expect(repeated.status).toBe(200);
    expect(repeated.body).toEqual(responses[0].body);
    expect(await db('payment_transactions').where({ payment_id: transactionCode })).toHaveLength(1);
  });

  it('records at most one successful charge for two different concurrent attempts', async () => {
    const { transactionCode } = await createIntent();
    const responses = await Promise.all([
      submitAttempt(transactionCode, attempt()),
      submitAttempt(transactionCode, attempt('succeeded', 'e_wallet')),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(responses.find(({ status }) => status === 409).body.error.code).toBe('PAYMENT_INTENT_CLOSED');
    expect(await db('payment_transactions').where({ payment_id: transactionCode, status: 'succeeded' }))
      .toHaveLength(1);
  });

  it('enforces one successful charge per payment in PostgreSQL', async () => {
    const { transactionCode } = await createIntent();
    expect((await submitAttempt(transactionCode, attempt())).status).toBe(201);

    await expect(db('payment_transactions').insert({
      payment_id: transactionCode,
      attempt_id: randomUUID(),
      kind: 'charge',
      method: 'card',
      status: 'succeeded',
      amount_vnd: amountVnd,
    })).rejects.toMatchObject({
      code: '23505',
      constraint: 'payment_transactions_successful_charge_unique',
    });
  });

  it('rejects reuse of an attempt ID for a different method or outcome', async () => {
    const { transactionCode } = await createIntent();
    const submitted = attempt('failed');
    expect((await submitAttempt(transactionCode, submitted)).status).toBe(201);

    for (const body of [{ ...submitted, method: 'e_wallet' }, { ...submitted, outcome: 'succeeded' }]) {
      const response = await submitAttempt(transactionCode, body);
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('PAYMENT_ATTEMPT_CONFLICT');
    }
    expect(await db('payment_transactions').where({ payment_id: transactionCode })).toHaveLength(1);
  });

  it('marks an expired pending intent and rejects attempts without recording a charge', async () => {
    const { transactionCode } = await createIntent();
    await db('payments').where({ id: transactionCode }).update({
      created_at: db.raw("now() - interval '16 minutes'"),
      expires_at: db.raw("now() - interval '1 minute'"),
    });

    for (let i = 0; i < 2; i++) {
      const response = await submitAttempt(transactionCode, attempt());
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('PAYMENT_INTENT_EXPIRED');
    }
    expect(await db('payments').where({ id: transactionCode }).first('status')).toEqual({ status: 'expired' });
    expect(await db('payment_transactions').where({ payment_id: transactionCode })).toHaveLength(0);
  });

  it('returns 404 for a valid but unknown transaction code', async () => {
    const response = await submitAttempt(randomUUID(), attempt());
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PAYMENT_INTENT_NOT_FOUND');
  });
});
