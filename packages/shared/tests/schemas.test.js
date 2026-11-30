import { describe, it, expect } from 'vitest';
import { paginationSchema, registerSchema } from '../src/index.js';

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
});
