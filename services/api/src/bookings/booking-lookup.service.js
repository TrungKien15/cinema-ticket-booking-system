import { db } from '../config/db.js';

export async function findBookingTicket(bookingCode) {
  const booking = await db('bookings as booking')
    .join('showtimes as showtime', 'showtime.id', 'booking.showtime_id')
    .join('movies as movie', 'movie.id', 'showtime.movie_id')
    .join('rooms as room', 'room.id', 'showtime.room_id')
    .join('cinemas as cinema', 'cinema.id', 'booking.cinema_id')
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
