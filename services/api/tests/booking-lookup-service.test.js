import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb, queryState } = vi.hoisted(() => {
  const state = { row: undefined, rows: [], total: 0 };
  const builder = {
    join() { return builder; },
    where() { return builder; },
    select() { return builder; },
    orderBy() { return builder; },
    limit() { return builder; },
    offset() { return builder; },
    clone() { return builder; },
    count() { return builder; },
    first: vi.fn(async () => (state.rows.length ? { total: state.total } : state.row)),
    then: (res, rej) => Promise.resolve(state.rows).then(res, rej),
  };
  const db = Object.assign(vi.fn(() => builder), {
    raw: vi.fn((sql) => ({ sql })),
  });
  return { mockDb: db, queryState: state };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));

const { findBookingTicket, listMyBookings } = await import('../src/bookings/booking-lookup.service.js');

describe('booking-lookup.service (K2.5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryState.row = undefined;
    queryState.rows = [];
    queryState.total = 0;
  });

  it('returns formatted ticket details with ISO timestamps and cancellation flag', async () => {
    const startsAt = new Date('2026-12-15T12:30:00.000Z');
    const paidAt = new Date('2026-12-14T10:00:00.000Z');
    queryState.row = {
      bookingCode: 'CIN2026OK',
      movieTitle: 'Mai',
      cinemaName: 'CinemaHub Q5',
      cinemaAddress: '227 Nguyễn Văn Cừ',
      roomName: 'Phòng 01',
      startsAt,
      format: '2D',
      status: 'confirmed',
      totalAmountVnd: 190000,
      paidAt,
      showtimeStatus: 'cancelled',
      seats: ['A1', 'A2'],
    };

    const ticket = await findBookingTicket('CIN2026OK');
    expect(ticket).toEqual({
      bookingCode: 'CIN2026OK',
      movieTitle: 'Mai',
      cinemaName: 'CinemaHub Q5',
      cinemaAddress: '227 Nguyễn Văn Cừ',
      roomName: 'Phòng 01',
      startsAt: startsAt.toISOString(),
      format: '2D',
      status: 'confirmed',
      totalAmountVnd: 190000,
      paidAt: paidAt.toISOString(),
      seats: ['A1', 'A2'],
      showtimeCancelled: true,
    });
  });

  it('returns null paidAt when unpaid and null when booking does not exist', async () => {
    queryState.row = {
      bookingCode: 'CIN2026PENDING',
      movieTitle: 'Dune 2',
      cinemaName: 'CinemaHub Q5',
      cinemaAddress: '227 Nguyễn Văn Cừ',
      roomName: 'IMAX',
      startsAt: new Date('2026-12-15T12:30:00.000Z'),
      format: 'IMAX',
      status: 'pending',
      totalAmountVnd: 150000,
      paidAt: null,
      showtimeStatus: 'on_sale',
      seats: ['B3'],
    };

    const pending = await findBookingTicket('CIN2026PENDING');
    expect(pending.paidAt).toBeNull();
    expect(pending.showtimeCancelled).toBe(false);

    queryState.row = undefined;
    expect(await findBookingTicket('MISSING')).toBeNull();
  });

  it('lists signed-in user bookings with pagination and ISO timestamps', async () => {
    const startsAt = new Date('2026-12-25T12:30:00.000Z');
    const createdAt = new Date('2026-12-20T09:00:00.000Z');
    queryState.total = 1;
    queryState.rows = [
      {
        id: 'b0000000-0000-4000-8000-000000000010',
        bookingCode: 'CIN2026ME',
        movieId: '55555555-5555-4555-8555-555555555501',
        movieTitle: 'Mai',
        posterUrl: null,
        cinemaName: 'CinemaHub Q5',
        cinemaAddress: '227 NVC',
        roomName: 'Phòng 01',
        startsAt,
        format: '2D',
        status: 'confirmed',
        totalAmountVnd: 190000,
        paidAt: null,
        createdAt,
        showtimeStatus: 'on_sale',
        seats: ['A1'],
      },
    ];

    const res = await listMyBookings({ userId: '20000000-0000-4000-8000-000000000010', page: 1, pageSize: 10, status: 'confirmed' });
    expect(res.meta).toEqual({ page: 1, pageSize: 10, total: 1, totalPages: 1 });
    expect(res.items[0]).toMatchObject({
      bookingCode: 'CIN2026ME',
      startsAt: startsAt.toISOString(),
      createdAt: createdAt.toISOString(),
      paidAt: null,
      showtimeCancelled: false,
      seats: ['A1'],
    });
  });
});
