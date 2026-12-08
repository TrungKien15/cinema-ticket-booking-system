import { db } from '../config/db.js';

const failureCodes = {
  succeeded: null,
  failed: 'DECLINED',
  insufficient_funds: 'INSUFFICIENT_FUNDS',
};

export async function createPaymentAttempt(transactionCode, { attemptId, method, outcome }) {
  const status = outcome === 'succeeded' ? 'succeeded' : 'failed';
  const failureCode = failureCodes[outcome];

  return db.transaction(async (trx) => {
    const payments = trx('payments').where({ id: transactionCode });
    // Serialize attempts for this payment while leaving other payments independent.
    const payment = await payments.clone().forUpdate().first('id', 'amount_vnd', 'status', 'expires_at');
    if (!payment) return { error: 'PAYMENT_INTENT_NOT_FOUND' };

    const existing = await trx('payment_transactions')
      .where({ payment_id: payment.id, kind: 'charge', attempt_id: attemptId })
      .first('method', 'status', 'failure_code', 'amount_vnd');
    const data = {
      transactionCode: payment.id,
      attemptId: attemptId.toLowerCase(),
      method,
      outcome,
      amountVnd: existing?.amount_vnd ?? payment.amount_vnd,
      expiresAt: payment.expires_at.toISOString(),
    };

    if (existing) {
      if (existing.method !== method || existing.status !== status || existing.failure_code !== failureCode) {
        return { error: 'PAYMENT_ATTEMPT_CONFLICT' };
      }
      return { created: false, data };
    }

    if (payment.status === 'expired') return { error: 'PAYMENT_INTENT_EXPIRED' };
    if (payment.status !== 'pending') return { error: 'PAYMENT_INTENT_CLOSED' };

    // Check the current database time after taking the lock. Waiting for another attempt can consume the deadline.
    const updated = await payments.clone()
      .where('expires_at', '>', trx.raw('clock_timestamp()'))
      .update({ status: status === 'succeeded' ? 'succeeded' : 'pending', updated_at: trx.raw('clock_timestamp()') });

    if (updated === 0) {
      await payments.update({ status: 'expired', updated_at: trx.raw('clock_timestamp()') });
      return { error: 'PAYMENT_INTENT_EXPIRED' };
    }

    await trx('payment_transactions').insert({
      payment_id: payment.id,
      attempt_id: attemptId,
      kind: 'charge',
      method,
      status,
      amount_vnd: payment.amount_vnd,
      failure_code: failureCode,
      created_at: trx.raw('clock_timestamp()'),
    });

    return { created: true, data };
  });
}
