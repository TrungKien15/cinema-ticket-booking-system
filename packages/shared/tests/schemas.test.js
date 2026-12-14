import { describe, it, expect } from 'vitest';
import {
  bookingPaySchema,
  changePasswordSchema,
  checkoutBookingSchema,
  cinemaCreateSchema,
  movieQuerySchema,
  paginationSchema,
  registerSchema,
  showtimeQuerySchema,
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
});
