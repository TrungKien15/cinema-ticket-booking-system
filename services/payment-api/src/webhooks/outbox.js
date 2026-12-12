import { randomUUID } from 'node:crypto';
import { PAYMENT_WEBHOOK_HEADERS, paymentWebhookEventSchema } from '@cinema/shared';
import { db } from '../config/db.js';
import { postWebhook, signWebhookMessage } from './sender.js';

export async function enqueuePaymentSucceeded(trx, { bookingId, transactionCode, amountVnd, method, occurredAt }) {
  const payload = paymentWebhookEventSchema.parse({
    eventId: randomUUID(),
    eventType: 'payment.succeeded',
    bookingId,
    transactionCode,
    amountVnd,
    method,
    occurredAt: occurredAt.toISOString(),
  });
  await trx('payment_webhook_outbox').insert({
    id: payload.eventId,
    payment_id: transactionCode,
    payload,
  });
}

async function sendEvent(url, payload, secret) {
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = signWebhookMessage(`${timestamp}.${body}`, secret).toString('hex');

  try {
    return await postWebhook(url, {
      body,
      headers: {
        'Content-Type': 'application/json',
        [PAYMENT_WEBHOOK_HEADERS.TIMESTAMP]: timestamp,
        [PAYMENT_WEBHOOK_HEADERS.SIGNATURE]: signature,
        [PAYMENT_WEBHOOK_HEADERS.EVENT_ID]: payload.eventId,
      },
    });
  } catch {
    return null;
  }
}

export async function deliverNextWebhook({ coreApiUrl, secret }) {
  const url = `${coreApiUrl.replace(/\/+$/, '')}/webhooks/payment`;

  return db.transaction(async (trx) => {
    // Lock one outbox row through the bounded HTTP attempt. Another worker can skip it.
    const event = await trx('payment_webhook_outbox')
      .whereNull('delivered_at')
      .whereNull('failed_at')
      .where('next_attempt_at', '<=', trx.fn.now())
      .orderBy(['next_attempt_at', 'id'])
      .forUpdate()
      .skipLocked()
      .first('id', 'payload', 'attempts');
    if (!event) return null;

    const status = await sendEvent(url, event.payload, secret);
    const attempts = event.attempts + 1;
    const update = { attempts, last_http_status: status };
    let delivery = 'retry';

    if (status >= 200 && status < 300) {
      update.delivered_at = trx.raw('clock_timestamp()');
      delivery = 'delivered';
    } else if (status === null || status === 408 || status === 429 || status >= 500) {
      const delaySeconds = Math.min(300, 2 ** Math.min(attempts, 9));
      update.next_attempt_at = trx.raw("clock_timestamp() + (? * interval '1 second')", [delaySeconds]);
    } else {
      update.failed_at = trx.raw('clock_timestamp()');
      delivery = 'failed';
    }

    await trx('payment_webhook_outbox').where({ id: event.id }).update(update);
    return { eventId: event.id, status, delivery };
  });
}
