import { describe, it, expect } from 'vitest';
import {
  changePasswordSchema,
  paginationSchema,
  registerSchema,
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
});
