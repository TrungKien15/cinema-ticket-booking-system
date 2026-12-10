import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { findBookingTicket } from '../src/bookings/booking-lookup.service.js';

vi.mock('../src/bookings/booking-lookup.service.js', () => ({ findBookingTicket: vi.fn() }));

const path = '/api/v1/bookings/lookup';
const bookingCode = 'K47A-QAXP-820';
const ticket = {
  bookingCode,
  movieTitle: 'Mưa Đỏ',
  cinemaName: 'Cinema Quận 1',
  cinemaAddress: '123 Nguyễn Huệ',
  roomName: 'Phòng 01',
  startsAt: '2026-12-07T12:30:00.000Z',
  format: '2D',
  status: 'confirmed',
  seats: ['A1', 'A2'],
  totalAmountVnd: 190_000,
  paidAt: '2026-12-07T03:00:00.000Z',
  showtimeCancelled: false,
};

describe('POST /bookings/lookup', () => {
  const app = createApp({ enableRateLimit: false });

  beforeEach(() => {
    vi.mocked(findBookingTicket).mockReset();
  });

  it('returns a paid ticket to a guest and strips private fields', async () => {
    vi.mocked(findBookingTicket).mockResolvedValue({
      ...ticket,
      customerEmail: 'guest@example.test',
      customerPhone: '0901234567',
      paymentIntentId: 'private-payment-id',
    });

    const response = await request(app).post(path).send({ bookingCode: ` ${bookingCode} ` });

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({ success: true, data: ticket });
    expect(findBookingTicket).toHaveBeenCalledExactlyOnceWith(bookingCode);
  });

  it('returns 404 for an unknown code without echoing it', async () => {
    vi.mocked(findBookingTicket).mockResolvedValue(null);
    const response = await request(app).post(path).send({ bookingCode });

    expect(response.status).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
    expect(response.text).not.toContain(bookingCode);
  });

  it.each([undefined, '  ', 'A'.repeat(21), 123])('rejects invalid booking code %s', async (invalidCode) => {
    const response = await request(app).post(path).send({ bookingCode: invalidCode });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(findBookingTicket).not.toHaveBeenCalled();
  });

  it('does not mark a pending order as paid', async () => {
    vi.mocked(findBookingTicket).mockResolvedValue({ ...ticket, status: 'pending', paidAt: null });
    const response = await request(app).post(path).send({ bookingCode });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: 'pending', paidAt: null });
  });

  it('returns a sanitized error when the database is unavailable', async () => {
    vi.mocked(findBookingTicket).mockRejectedValue(new Error('private database error'));
    const response = await request(app).post(path).send({ bookingCode });

    expect(response.status).toBe(500);
    expect(response.text).not.toContain('private database error');
  });

  it('rate-limits repeated valid attempts, including missing tickets', async () => {
    vi.mocked(findBookingTicket).mockResolvedValue(null);
    const limitedApp = createApp();

    for (let attempt = 0; attempt < 20; attempt++) {
      expect((await request(limitedApp).post(path).send({ bookingCode })).status).toBe(404);
    }
    const response = await request(limitedApp).post(path).send({ bookingCode });
    expect(response.status).toBe(429);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(findBookingTicket).toHaveBeenCalledTimes(20);
  });
});
