import { describe, expect, it } from 'vitest';
import { pathAfterSignIn } from './workspace';

describe('pathAfterSignIn', () => {
  it.each([
    ['customer', undefined, '/'],
    ['customer', '/booking/abc?x=1', '/booking/abc?x=1'],
    ['customer', '/movies?q=mai', '/movies?q=mai'],
    ['admin', undefined, '/admin'],
    // Browsing pages do not keep someone who works here from their own area; unfinished tasks do.
    ['manager', '/movies', '/admin'],
    ['manager', '/admin/showtimes?page=2', '/admin/showtimes?page=2'],
    ['staff', '/', '/staff/check-in'],
    ['staff', '/booking/abc', '/booking/abc'],
  ])('sends %s from %s to %s', (role, returnTo, expected) => {
    expect(pathAfterSignIn(returnTo, role)).toBe(expected);
  });

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', '/login', '/reset-password?token=x', 42])(
    'ignores %s', (returnTo) => expect(pathAfterSignIn(returnTo, 'customer')).toBe('/')
  );
});
