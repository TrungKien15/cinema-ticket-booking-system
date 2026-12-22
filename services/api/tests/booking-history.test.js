import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/auth/tokens.js';
import { listMyBookings } from '../src/bookings/booking-lookup.service.js';

vi.mock('../src/bookings/booking-lookup.service.js', () => ({
  findBookingTicket: vi.fn(),
  listMyBookings: vi.fn(),
}));

const USER_ID = '20000000-0000-4000-8000-000000000010';
const BOOKING_ID = 'b0000000-0000-4000-8000-000000000010';
const MOVIE_ID = '55555555-5555-4555-8555-555555555501';

describe('GET /api/v1/bookings/me', () => {
  const app = createApp({ enableRateLimit: false });
  let token;

  beforeEach(async () => {
    vi.clearAllMocks();
    token = await signAccessToken({ id: USER_ID, role: 'customer', cinema_id: null });
    vi.mocked(listMyBookings).mockResolvedValue({
      items: [
        {
          id: BOOKING_ID,
          bookingCode: 'CIN2026ME01',
          movieId: MOVIE_ID,
          movieTitle: 'Mưa Đỏ',
          posterUrl: null,
          cinemaName: 'CinemaHub Q5',
          cinemaAddress: '227 Nguyễn Văn Cừ',
          roomName: 'Phòng 01',
          startsAt: '2026-12-25T12:30:00.000Z',
          format: '2D',
          status: 'confirmed',
          seats: ['B2', 'B3'],
          totalAmountVnd: 190_000,
          paidAt: '2026-12-20T09:00:00.000Z',
          createdAt: '2026-12-20T08:55:00.000Z',
          showtimeCancelled: false,
        },
      ],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
  });

  it('requires authentication and is not shadowed by /:bookingId', async () => {
    const res = await request(app).get('/api/v1/bookings/me');
    expect(res.status).toBe(401);
    expect(listMyBookings).not.toHaveBeenCalled();
  });

  it('returns paginated bookings strictly scoped to the signed-in user', async () => {
    const res = await request(app)
      .get('/api/v1/bookings/me?page=1&pageSize=10&status=confirmed')
      .auth(token, { type: 'bearer' });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].bookingCode).toBe('CIN2026ME01');
    expect(res.body.meta).toEqual({ page: 1, pageSize: 10, total: 1, totalPages: 1 });
    expect(listMyBookings).toHaveBeenCalledWith({
      userId: USER_ID,
      page: 1,
      pageSize: 10,
      status: 'confirmed',
    });
  });

  it('rejects invalid status filter and oversized pageSize with 422', async () => {
    const badStatus = await request(app)
      .get('/api/v1/bookings/me?status=bogus')
      .auth(token, { type: 'bearer' });
    expect(badStatus.status).toBe(422);

    const badSize = await request(app)
      .get('/api/v1/bookings/me?pageSize=200')
      .auth(token, { type: 'bearer' });
    expect(badSize.status).toBe(422);
    expect(listMyBookings).not.toHaveBeenCalled();
  });
});
