import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/config/db.js';

describe.skipIf(!process.env.PAYMENT_DATABASE_TEST_URL)('Payment PostgreSQL schema', () => {
  beforeAll(async () => {
    await db.migrate.latest();
  });

  afterAll(async () => db.destroy());

  it('seeds payments, transactions and refunds without duplicating demo data', async () => {
    await db.seed.run();
    await db.seed.run();

    const refunds = await db('refund_requests')
      .join('payments', 'payments.id', 'refund_requests.payment_id')
      .join('payment_transactions', 'payments.id', 'payment_transactions.payment_id')
      .where('payments.booking_id', 'b0000000-0000-4000-8000-000000000001')
      .orderBy('payment_transactions.kind')
      .select('refund_requests.amount_vnd as refund', 'payment_transactions.kind');

    expect(refunds).toEqual([
      { refund: 95000, kind: 'charge' },
      { refund: 95000, kind: 'refund' },
    ]);
  });

  it('sets a five-second statement timeout on payment connections', async () => {
    const { rows } = await db.raw('SHOW statement_timeout');

    expect(rows[0].statement_timeout).toBe('5s');
  });
});
