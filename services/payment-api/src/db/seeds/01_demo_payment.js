const paymentId = 'a0000000-0000-4000-8000-000000000001';
const amountVnd = 95000;
const createdAt = '2026-12-01T10:00:00.000Z';
const expiresAt = '2026-12-01T10:15:00.000Z';

export async function seed(knex) {
  await knex.transaction(async (trx) => {
    await trx('payments').insert({
      id: paymentId,
      booking_id: 'b0000000-0000-4000-8000-000000000001',
      amount_vnd: amountVnd,
      status: 'refunded',
      created_at: createdAt,
      updated_at: expiresAt,
      expires_at: expiresAt,
    }).onConflict('id').ignore();

    await trx('payment_transactions').insert([
      {
        id: 'c0000000-0000-4000-8000-000000000001',
        payment_id: paymentId,
        kind: 'charge',
        status: 'succeeded',
        amount_vnd: amountVnd,
        created_at: '2026-12-01T10:05:00.000Z',
      },
      {
        id: 'c0000000-0000-4000-8000-000000000002',
        payment_id: paymentId,
        kind: 'refund',
        status: 'succeeded',
        amount_vnd: amountVnd,
        created_at: expiresAt,
      },
    ]).onConflict('id').ignore();

    await trx('refund_requests').insert({
      id: 'd0000000-0000-4000-8000-000000000001',
      payment_id: paymentId,
      amount_vnd: amountVnd,
      status: 'succeeded',
      created_at: expiresAt,
      updated_at: expiresAt,
    }).onConflict('id').ignore();
  });
}
