import { sendTicketSchema } from '@cinema/shared';
import { findBookingTicketForDelivery } from '../bookings/booking-lookup.service.js';
import { cancelBookingOfCancelledShowtime } from '../bookings/booking-cancel.service.js';
import { signTicketVerificationToken } from '../bookings/ticket-token.js';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

async function notifyTicketIssued(bookingId) {
  try {
    const ticket = await findBookingTicketForDelivery(bookingId);
    if (!ticket?.recipientEmail) return;

    const verificationToken = signTicketVerificationToken(ticket.bookingId, ticket.bookingCode);
    const payload = sendTicketSchema.parse({ ...ticket, verificationToken });
    const response = await fetch(`${env.NOTIFICATION_API_URL}/notifications/send-ticket`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': env.INTERNAL_API_KEY,
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      logger.warn({ bookingId, status: response.status }, 'Notification API returned non-OK for ticket email');
    }
  } catch (err) {
    logger.warn({ bookingId, error: err?.message }, 'Could not deliver ticket email');
  }
}

export async function processPaymentWebhookEvent(event) {
  const result = await db.transaction(async (trx) => {
    const [insertedEvent] = await trx('processed_webhook_events')
      .insert({
        event_id: event.eventId,
        event_type: event.eventType,
        booking_id: event.bookingId,
        transaction_code: event.transactionCode,
      })
      .onConflict('event_id')
      .ignore()
      .returning('event_id');

    if (!insertedEvent) {
      const existing = await trx('processed_webhook_events').where({ event_id: event.eventId })
        .first('reconciliation_reason');
      return { received: true, duplicate: true, reconciliationRequired: Boolean(existing?.reconciliation_reason) };
    }

    const booking = await trx('bookings')
      .where({ id: event.bookingId })
      .forUpdate()
      .first('id', 'showtime_id', 'total_amount_vnd', 'status', 'payment_intent_id');

    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đơn đặt vé cho sự kiện thanh toán');
    }

    const now = new Date();
    if (event.eventType === 'payment.succeeded') {
      if (booking.total_amount_vnd !== event.amountVnd) {
        throw new AppError(409, 'PAYMENT_AMOUNT_MISMATCH', 'Số tiền thanh toán không khớp với đơn đặt vé');
      }

      if (['confirmed', 'checked_in'].includes(booking.status) && booking.payment_intent_id === event.transactionCode) {
        return { received: true, duplicate: false };
      }

      const bookedSeats = booking.status === 'pending'
        ? await trx('booking_seats').where({ booking_id: booking.id, status: 'held' }).update({ status: 'booked' })
        : 0;
      if (bookedSeats === 0) {
        await trx('processed_webhook_events').where({ event_id: event.eventId }).update({
          reconciliation_reason: 'SEAT_HOLD_UNAVAILABLE',
          reconciliation_amount_vnd: event.amountVnd,
        });
        return { received: true, duplicate: false, reconciliationRequired: true };
      }

      await trx('bookings').where({ id: booking.id }).update({
        status: 'confirmed',
        payment_intent_id: event.transactionCode,
        paid_at: new Date(event.occurredAt),
        updated_at: now,
      });

      return {
        received: true,
        duplicate: false,
        shouldNotify: true,
        showtimeId: booking.showtime_id,
      };
    }

    // payment.expired
    if (booking.status === 'pending') {
      await trx('bookings')
        .where({ id: booking.id })
        .update({ status: 'expired', updated_at: now });

      await trx('booking_seats')
        .where({ booking_id: booking.id, status: 'held' })
        .update({ status: 'released' });
    }

    return { received: true, duplicate: false };
  });

  if (result.shouldNotify) {
    // Read after the commit: a showtime cancelled later than this finds the confirmed ticket by itself.
    const showtime = await db('showtimes').where({ id: result.showtimeId }).first('status');
    if (showtime?.status === 'cancelled') void cancelBookingOfCancelledShowtime(event.bookingId);
    else await notifyTicketIssued(event.bookingId);
  }
  if (result.reconciliationRequired && !result.duplicate) {
    logger.warn({ eventId: event.eventId, bookingId: event.bookingId }, 'Payment webhook requires reconciliation');
  }

  return {
    received: result.received,
    duplicate: result.duplicate,
    ...(result.reconciliationRequired && { reconciliationRequired: true }),
  };
}
