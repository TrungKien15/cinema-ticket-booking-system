import { db } from '../config/db.js';

const intentColumns = ['id', 'booking_id', 'amount_vnd', 'status', 'expires_at'];

export async function createPaymentIntent({ bookingId, amountVnd }) {
  const [inserted] = await db('payments')
    .insert({
      booking_id: bookingId,
      amount_vnd: amountVnd,
      expires_at: db.raw("now() + interval '15 minutes'"),
    })
    .onConflict('booking_id').ignore()
    .returning(intentColumns);

  // After an insert conflict the next statement can see the winning request's committed row.
  const payment = inserted ?? await db('payments')
    .where({ booking_id: bookingId, amount_vnd: amountVnd, status: 'pending' })
    .where('expires_at', '>', db.fn.now())
    .first(intentColumns);

  if (!payment) return null;

  return {
    created: Boolean(inserted),
    data: {
      bookingId: payment.booking_id,
      transactionCode: payment.id,
      amountVnd: payment.amount_vnd,
      status: payment.status,
      expiresAt: payment.expires_at.toISOString(),
    },
  };
}
