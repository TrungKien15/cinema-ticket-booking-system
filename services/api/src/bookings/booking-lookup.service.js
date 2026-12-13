import { db } from '../config/db.js';

function bookingTicketQuery() {
  return db('bookings as booking')
    .join('showtimes as showtime', 'showtime.id', 'booking.showtime_id')
    .join('movies as movie', 'movie.id', 'showtime.movie_id')
    .join('rooms as room', 'room.id', 'showtime.room_id')
    .join('cinemas as cinema', 'cinema.id', 'booking.cinema_id');
}

export async function findBookingTicket(bookingCode) {
  const booking = await bookingTicketQuery()
    .where('booking.booking_code', bookingCode)
    .select({
      bookingCode: 'booking.booking_code',
      movieTitle: 'movie.title',
      cinemaName: 'cinema.name',
      cinemaAddress: 'cinema.address',
      roomName: 'room.name',
      startsAt: 'showtime.starts_at',
      format: 'showtime.format',
      status: 'booking.status',
      totalAmountVnd: 'booking.total_amount_vnd',
      paidAt: 'booking.paid_at',
      showtimeStatus: 'showtime.status',
    })
    .select(db.raw(`array(
      select distinct seat.seat_code
      from booking_seats as seat
      where seat.booking_id = booking.id
      order by seat.seat_code
    ) as seats`))
    .first();

  if (!booking) return null;

  const { startsAt, paidAt, showtimeStatus, ...ticket } = booking;
  return {
    ...ticket,
    startsAt: startsAt.toISOString(),
    paidAt: paidAt?.toISOString() ?? null,
    showtimeCancelled: showtimeStatus === 'cancelled',
  };
}

export async function findBookingTicketForDelivery(bookingId) {
  const booking = await bookingTicketQuery()
    .leftJoin('users as customer', 'customer.id', 'booking.user_id')
    .where('booking.id', bookingId)
    .whereIn('booking.status', ['confirmed', 'checked_in'])
    .select({
      bookingId: 'booking.id',
      bookingCode: 'booking.booking_code',
      movieTitle: 'movie.title',
      cinemaName: 'cinema.name',
      roomName: 'room.name',
      showtimeStartsAt: 'showtime.starts_at',
    })
    .select(
      db.raw(`coalesce(nullif(btrim(booking.customer_email), ''), customer.email) as "recipientEmail"`),
      db.raw(`coalesce(nullif(btrim(booking.customer_name), ''), customer.full_name) as "customerName"`),
    )
    .select(db.raw(`array(
      select seat.seat_code
      from booking_seats as seat
      where seat.booking_id = booking.id and seat.status = 'booked'
      order by seat.seat_code
    ) as "seatCodes"`))
    .select(db.raw(`coalesce((
      select json_agg(json_build_object('name', concession.name, 'quantity', item.quantity)
        order by concession.name, item.id)
      from booking_concessions as item
      join concessions as concession on concession.id = item.concession_id
      where item.booking_id = booking.id
    ), '[]'::json) as combos`))
    .first();

  return booking && { ...booking, showtimeStartsAt: booking.showtimeStartsAt.toISOString() };
}
