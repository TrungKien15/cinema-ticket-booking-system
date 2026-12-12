import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { PAYMENT_WEBHOOK_HEADERS } from '@cinema/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/config/db.js';
import { createPaymentAttempt } from '../src/payments/attempt.js';
import { createPaymentIntent } from '../src/payments/intent.js';
import { deliverNextWebhook } from '../src/webhooks/outbox.js';

const secret = 'webhook-integration-test-secret';

async function withCore(statuses, run) {
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
    res.writeHead(statuses[requests.length - 1] ?? 500).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run(`http://127.0.0.1:${server.address().port}/api/v1/`, requests);
  } finally {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
}

async function makePayment() {
  const bookingId = randomUUID();
  const intent = await createPaymentIntent({ bookingId, amountVnd: 95_000 });
  const attempt = { attemptId: randomUUID(), method: 'card', outcome: 'succeeded' };
  return { bookingId, transactionCode: intent.data.transactionCode, attempt };
}

describe.skipIf(!process.env.PAYMENT_DATABASE_TEST_URL)('Payment webhook outbox on PostgreSQL', () => {
  beforeAll(async () => {
    await db.migrate.latest();
  });

  afterAll(async () => db.destroy());

  it('queues one event for a successful payment, including after the same attempt is replayed', async () => {
    const { bookingId, transactionCode, attempt } = await makePayment();
    await createPaymentAttempt(transactionCode, { ...attempt, attemptId: randomUUID(), outcome: 'insufficient_funds' });
    expect(await db('payment_webhook_outbox').where({ payment_id: transactionCode })).toHaveLength(0);

    await createPaymentAttempt(transactionCode, attempt);
    await createPaymentAttempt(transactionCode, attempt);
    const events = await db('payment_webhook_outbox').where({ payment_id: transactionCode });
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event.payload).toEqual({
      eventId: event.id,
      eventType: 'payment.succeeded',
      bookingId,
      transactionCode,
      amountVnd: 95_000,
      method: 'card',
      occurredAt: expect.any(String),
    });
  });

  it('keeps a failed delivery in PostgreSQL and re-signs the same event when it succeeds later', async () => {
    const { transactionCode, attempt } = await makePayment();
    await createPaymentAttempt(transactionCode, attempt);
    const original = await db('payment_webhook_outbox').where({ payment_id: transactionCode }).first();

    // Target this event ahead of any other fixture created by the Payment test suites.
    await db('payment_webhook_outbox').where({ id: original.id }).update({ next_attempt_at: new Date(0) });
    await withCore([503, 200], async (coreApiUrl, requests) => {
      await deliverNextWebhook({ coreApiUrl, secret });
      const failed = await db('payment_webhook_outbox').where({ id: original.id }).first();
      expect(failed).toMatchObject({ attempts: 1, last_http_status: 503, delivered_at: null, failed_at: null });
      expect(failed.next_attempt_at.getTime()).toBeGreaterThan(Date.now());

      await db('payment_webhook_outbox').where({ id: original.id }).update({ next_attempt_at: new Date(0) });
      await deliverNextWebhook({ coreApiUrl, secret });
      const delivered = await db('payment_webhook_outbox').where({ id: original.id }).first();
      expect(delivered).toMatchObject({ attempts: 2, last_http_status: 200, delivered_at: expect.any(Date) });

      expect(requests).toHaveLength(2);
      for (const { url, headers, body } of requests) {
        const timestamp = headers[PAYMENT_WEBHOOK_HEADERS.TIMESTAMP];
        expect(url).toBe('/api/v1/webhooks/payment');
        expect(timestamp).toMatch(/^\d+$/);
        expect(headers[PAYMENT_WEBHOOK_HEADERS.EVENT_ID]).toBe(original.id);
        expect(JSON.parse(body)).toEqual(original.payload);
        expect(headers[PAYMENT_WEBHOOK_HEADERS.SIGNATURE])
          .toBe(createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex'));
      }
    });
  });

  it('keeps a record of a rejected delivery without scheduling another attempt', async () => {
    const { transactionCode, attempt } = await makePayment();
    await createPaymentAttempt(transactionCode, attempt);
    const event = await db('payment_webhook_outbox').where({ payment_id: transactionCode }).first();
    await db('payment_webhook_outbox').where({ id: event.id }).update({ next_attempt_at: new Date(0) });

    await withCore([401], async (coreApiUrl) => {
      await deliverNextWebhook({ coreApiUrl, secret });
      expect(await db('payment_webhook_outbox').where({ id: event.id }).first()).toMatchObject({
        attempts: 1,
        last_http_status: 401,
        delivered_at: null,
        failed_at: expect.any(Date),
      });
    });
  });
});
