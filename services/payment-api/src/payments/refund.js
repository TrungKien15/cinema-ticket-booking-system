import { db } from '../config/db.js';

export async function createPaymentRefund(transactionCode, { refundRequestId, amountVnd, reason }) {
  const normalizedReason = reason ?? null;

  return db.transaction(async (trx) => {
    const payment = await trx('payments')
      .where({ id: transactionCode })
      .forUpdate()
      .first('id', 'booking_id', 'amount_vnd', 'status');
    if (!payment) return { error: 'PAYMENT_INTENT_NOT_FOUND' };

    const existing = await trx('refund_requests')
      .where({ payment_id: payment.id, refund_request_id: refundRequestId })
      .first('id', 'amount_vnd', 'reason', 'created_at');

    if (existing) {
      if (existing.amount_vnd !== amountVnd || (existing.reason ?? null) !== normalizedReason) {
        return { error: 'REFUND_REQUEST_CONFLICT' };
      }
      return {
        created: false,
        data: {
          refundId: existing.id,
          refundRequestId: refundRequestId.toLowerCase(),
          transactionCode: payment.id,
          bookingId: payment.booking_id,
          amountVnd: existing.amount_vnd,
          status: 'succeeded',
          reason: existing.reason ?? null,
          refundedAt: existing.created_at.toISOString(),
        },
      };
    }

    if (payment.status === 'refunded') return { error: 'PAYMENT_ALREADY_REFUNDED' };
    if (payment.status !== 'succeeded') return { error: 'PAYMENT_NOT_REFUNDABLE' };
    if (amountVnd > payment.amount_vnd) return { error: 'REFUND_AMOUNT_EXCEEDS_PAYMENT' };

    await trx('payments')
      .where({ id: payment.id })
      .update({ status: 'refunded', updated_at: trx.raw('clock_timestamp()') });

    const [refund] = await trx('refund_requests')
      .insert({
        payment_id: payment.id,
        refund_request_id: refundRequestId,
        amount_vnd: amountVnd,
        status: 'succeeded',
        reason: normalizedReason,
        created_at: trx.raw('clock_timestamp()'),
        updated_at: trx.raw('clock_timestamp()'),
      })
      .returning(['id', 'created_at']);

    await trx('payment_transactions').insert({
      payment_id: payment.id,
      kind: 'refund',
      status: 'succeeded',
      amount_vnd: amountVnd,
      created_at: trx.raw('clock_timestamp()'),
    });

    return {
      created: true,
      data: {
        refundId: refund.id,
        refundRequestId: refundRequestId.toLowerCase(),
        transactionCode: payment.id,
        bookingId: payment.booking_id,
        amountVnd,
        status: 'succeeded',
        reason: normalizedReason,
        refundedAt: refund.created_at.toISOString(),
      },
    };
  });
}
