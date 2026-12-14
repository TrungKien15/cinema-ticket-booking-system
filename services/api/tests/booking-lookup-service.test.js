import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb, queryState } = vi.hoisted(() => {
  const state = { row: undefined };
  const builder = {
    join() { return builder; },
    where() { return builder; },
    select() { return builder; },
    first: vi.fn(async () => state.row),
  };
  const db = Object.assign(vi.fn(() => builder), {
    raw: vi.fn((sql) => ({ sql })),
  });
  return { mockDb: db, queryState: state };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));

const { findBookingTicket } = await import('../src/bookings/booking-lookup.service.js');

describe('booking-lookup.service (K2.5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryState.row = undefined;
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
});
