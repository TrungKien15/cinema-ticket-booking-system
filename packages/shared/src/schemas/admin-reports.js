import { z } from 'zod';

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Định dạng ngày phải là YYYY-MM-DD');
const money = z.int().nonnegative();
const count = z.int().nonnegative();
const rate = z.number().min(0).max(1);

export const revenueReportQuerySchema = z
  .object({
    from: dateKey,
    to: dateKey,
    cinemaId: z.uuid().optional(),
  })
  .refine(({ from, to }) => from <= to, {
    message: 'Ngày bắt đầu phải trước ngày kết thúc.',
    path: ['to'],
  });

export const revenueReportSchema = z.object({
  from: dateKey,
  to: dateKey,
  cinemaId: z.uuid().nullable(),
  summary: z.object({
    revenueVnd: money,
    ticketRevenueVnd: money,
    comboRevenueVnd: money,
    ticketsSold: count,
    bookingsCount: count,
    occupancyRate: rate,
  }),
  byMovie: z.array(
    z.object({
      movieId: z.uuid(),
      movieTitle: z.string().min(1),
      revenueVnd: money,
      ticketsSold: count,
      occupancyRate: rate,
    })
  ),
  byCinema: z.array(
    z.object({
      cinemaId: z.uuid(),
      cinemaName: z.string().min(1),
      revenueVnd: money,
      ticketsSold: count,
      occupancyRate: rate,
    })
  ),
  byDate: z.array(
    z.object({
      date: dateKey,
      revenueVnd: money,
      ticketsSold: count,
      occupancyRate: rate,
    })
  ),
  occupancyByRoom: z.array(
    z.object({
      roomId: z.uuid(),
      roomName: z.string().min(1),
      cinemaName: z.string().min(1),
      showtimesCount: count,
      seatsSold: count,
      seatCapacity: count,
      occupancyRate: rate,
    })
  ),
});
