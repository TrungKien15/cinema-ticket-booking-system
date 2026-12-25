import { describe, it, expect } from 'vitest';
import {
  adminComboFormSchema,
  adminComboUpdateSchema,
  adminMovieGenresSchema,
  bookingPaySchema,
  cancelBookingByCodeSchema,
  cancelBookingSchema,
  changePasswordSchema,
  checkoutBookingSchema,
  cinemaCreateSchema,
  createPaymentRefundSchema,
  movieQuerySchema,
  myBookingsQuerySchema,
  paginationSchema,
  registerSchema,
  revenueReportQuerySchema,
  revenueReportSchema,
  sendCancellationSchema,
  showtimeQuerySchema,
  staffCheckInResultSchema,
  staffCheckInSchema,
  verifyEmailSchema,
} from '../src/index.js';

describe('Shared Schemas', () => {
  it('validates default pagination values', () => {
    const parsed = paginationSchema.parse({});
    expect(parsed).toEqual({ page: 1, pageSize: 20 });
  });

  it('rejects pageSize > 100 as per DoS requirement', () => {
    expect(() => paginationSchema.parse({ pageSize: 150 })).toThrow();
  });

  it('validates registration schema correctly', () => {
    const validUser = {
      email: 'test@example.com',
      password: 'Password123',
      fullName: 'Nguyen Van A',
    };
    expect(() => registerSchema.parse(validUser)).not.toThrow();
  });

  it('validates verifyEmailSchema and changePasswordSchema', () => {
    expect(verifyEmailSchema.parse({ token: 'abc123' })).toEqual({ token: 'abc123' });
    expect(() => verifyEmailSchema.parse({ token: '   ' })).toThrow();

    expect(() =>
      changePasswordSchema.parse({ currentPassword: 'Old12345', newPassword: 'NewPassword1' })
    ).not.toThrow();
    expect(() =>
      changePasswordSchema.parse({ currentPassword: 'Old12345', newPassword: 'weak' })
    ).toThrow();
  });

  it('validates catalog query allowlists and creation schemas (K2.1)', () => {
    expect(movieQuerySchema.parse({})).toMatchObject({
      page: 1,
      pageSize: 20,
      sortBy: 'release_date',
      sortOrder: 'desc',
    });
    expect(() => movieQuerySchema.parse({ sortBy: 'password_hash' })).toThrow();
    expect(() => movieQuerySchema.parse({ pageSize: 200 })).toThrow();

    expect(showtimeQuerySchema.parse({ format: 'IMAX', slot: 'evening', date: '2026-12-20' })).toMatchObject({
      format: 'IMAX',
      slot: 'evening',
      date: '2026-12-20',
      status: 'on_sale',
    });

    expect(() =>
      cinemaCreateSchema.parse({ name: 'Cinema Q5', address: '227 Nguyễn Văn Cừ', city: 'TP.HCM' })
    ).not.toThrow();
  });

  it('validates checkoutBookingSchema and bookingPaySchema (K3.1)', () => {
    const validCheckout = checkoutBookingSchema.parse({
      holdToken: 'hold-abc-123',
      customerName: 'Trần Trung Kiên',
      customerEmail: 'kien@cinema.vn',
      customerPhone: '0901234567',
      combos: [{ concessionId: '77777777-7777-4777-8777-777777777701', quantity: 2 }],
    });
    expect(validCheckout.combos).toHaveLength(1);
    expect(() =>
      checkoutBookingSchema.parse({
        holdToken: 'hold-abc-123',
        customerName: 'A',
        customerEmail: 'bad-email',
        customerPhone: '123',
      })
    ).toThrow();

    expect(bookingPaySchema.parse({ method: 'card' })).toEqual({
      method: 'card',
      outcome: 'succeeded',
    });
    expect(() => bookingPaySchema.parse({ method: 'crypto' })).toThrow();
  });

  it('validates refund, booking cancellation, and cancellation email schemas (N3.1)', () => {
    expect(
      createPaymentRefundSchema.parse({
        refundRequestId: '11111111-1111-4111-8111-111111111111',
        amountVnd: 95_000,
        reason: 'Khách hủy vé trước 24 giờ',
      })
    ).toEqual({
      refundRequestId: '11111111-1111-4111-8111-111111111111',
      amountVnd: 95_000,
      reason: 'Khách hủy vé trước 24 giờ',
    });
    expect(() =>
      createPaymentRefundSchema.parse({
        refundRequestId: 'invalid-uuid',
        amountVnd: 0,
      })
    ).toThrow();
    expect(() =>
      createPaymentRefundSchema.parse({
        refundRequestId: '11111111-1111-4111-8111-111111111111',
        amountVnd: 50_000,
        extraField: true,
      })
    ).toThrow();

    expect(cancelBookingSchema.parse({})).toEqual({});
    expect(() => cancelBookingSchema.parse({ reason: '   ' })).toThrow();

    expect(
      cancelBookingByCodeSchema.parse({
        bookingCode: ' CIN202601 ',
        customerEmail: 'guest@cinema.vn',
      })
    ).toEqual({
      bookingCode: 'CIN202601',
      customerEmail: 'guest@cinema.vn',
    });
    expect(() =>
      cancelBookingByCodeSchema.parse({
        bookingCode: 'CIN202601',
        customerEmail: 'not-an-email',
      })
    ).toThrow();

    expect(() =>
      sendCancellationSchema.parse({
        bookingId: 'b0000000-0000-4000-8000-000000000042',
        bookingCode: 'CIN202601',
        recipientEmail: 'guest@cinema.vn',
        customerName: 'Nguyễn Văn A',
        cinemaName: 'CinemaHub Nguyễn Văn Cừ',
        movieTitle: 'Mai',
        roomName: 'Phòng 01',
        showtimeStartsAt: '2026-12-20T12:30:00.000Z',
        seatCodes: ['A1', 'A2'],
        totalAmountVnd: 190_000,
        refundAmountVnd: 95_000,
        refundPercentage: 50,
        cancelledAt: '2026-12-19T12:30:00.000Z',
        reason: 'Đổi lịch',
      })
    ).not.toThrow();
    expect(() =>
      sendCancellationSchema.parse({
        bookingId: 'b0000000-0000-4000-8000-000000000042',
        bookingCode: 'CIN202601',
        recipientEmail: 'guest@cinema.vn',
        cinemaName: 'CinemaHub',
        movieTitle: 'Mai',
        roomName: 'Phòng 01',
        showtimeStartsAt: '2026-12-20T12:30:00.000Z',
        seatCodes: [],
        totalAmountVnd: 190_000,
        refundAmountVnd: 95_000,
        refundPercentage: 150,
        cancelledAt: '2026-12-19T12:30:00.000Z',
      })
    ).toThrow();
  });

  it('validates staff check-in and admin revenue report schemas', () => {
    expect(staffCheckInSchema.parse({ bookingCode: ' CIN01 ', verificationToken: 'tok_1' })).toEqual({
      bookingCode: 'CIN01',
      verificationToken: 'tok_1',
    });
    expect(
      staffCheckInResultSchema.parse({
        bookingCode: 'CIN01',
        customerName: 'Khách hàng',
        movieTitle: 'Mai',
        cinemaName: 'CinemaHub Q5',
        roomName: 'Phòng 01',
        startsAt: '2026-12-20T12:30:00.000Z',
        format: '2D',
        seats: ['A1'],
        status: 'checked_in',
        checkedInAt: '2026-12-20T12:00:00.000Z',
      }).status
    ).toBe('checked_in');

    expect(revenueReportQuerySchema.parse({ from: '2026-12-01', to: '2026-12-19' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-19',
    });
    expect(() => revenueReportQuerySchema.parse({ from: '2026-12-20', to: '2026-12-19' })).toThrow();
    expect(
      revenueReportSchema.parse({
        from: '2026-12-01',
        to: '2026-12-19',
        cinemaId: null,
        summary: {
          revenueVnd: 0,
          ticketRevenueVnd: 0,
          comboRevenueVnd: 0,
          ticketsSold: 0,
          bookingsCount: 0,
          occupancyRate: 0,
        },
        byMovie: [],
        byCinema: [],
        byDate: [],
        occupancyByRoom: [],
      }).summary.revenueVnd
    ).toBe(0);
  });

  it('validates booking history, admin combo CRUD, and movie genres schemas', () => {
    expect(myBookingsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, status: 'all' });
    expect(() => myBookingsQuerySchema.parse({ status: 'unknown' })).toThrow();

    expect(
      adminComboFormSchema.parse({ name: 'Combo Solo', priceVnd: 79000, imageUrl: '' })
    ).toMatchObject({ name: 'Combo Solo', priceVnd: 79000, imageUrl: '', isActive: true });
    expect(() => adminComboFormSchema.parse({ name: '   ', priceVnd: 1000 })).toThrow();
    expect(adminComboUpdateSchema.parse({ priceVnd: 85000 })).toEqual({ priceVnd: 85000 });

    const genreId = '70000000-0000-4000-8000-000000000001';
    expect(adminMovieGenresSchema.parse({ genreIds: [genreId] })).toEqual({ genreIds: [genreId] });
    expect(() => adminMovieGenresSchema.parse({ genreIds: ['bad-id'] })).toThrow();
  });
});
