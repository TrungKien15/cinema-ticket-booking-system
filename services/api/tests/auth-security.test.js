import { describe, it, expect, vi } from 'vitest';
import { SignJWT } from 'jose';
import {
  generateOpaqueToken,
  getRefreshCookieOptions,
  hashToken,
  signAccessToken,
  verifyAccessToken,
} from '../src/auth/tokens.js';
import {
  authenticate,
  authorize,
  ensureResourceOwner,
  scopeToCinema,
} from '../src/middlewares/auth.js';
import { verifyCookieOrigin } from '../src/middlewares/security.js';
import { env } from '../src/config/env.js';

function createMockReq(headers = {}, user = undefined) {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    user,
    get: (name) => lower[name.toLowerCase()],
  };
}

describe('JWT & Token Security (Section 3.1)', () => {
  it('signs and verifies a valid 15m HS256 JWT access token', async () => {
    const token = await signAccessToken({
      id: 'user-1',
      role: 'manager',
      cinema_id: 'cinema-a',
    });

    const decoded = await verifyAccessToken(token);
    expect(decoded).toEqual({
      id: 'user-1',
      role: 'manager',
      cinemaId: 'cinema-a',
    });
  });

  it('rejects tampered JWT payload, alg: none, and expired tokens', async () => {
    const token = await signAccessToken({ id: 'user-1', role: 'customer', cinema_id: null });
    const [header, payload, signature] = token.split('.');

    // 1. Tampered payload
    const fakePayload = Buffer.from(
      JSON.stringify({ sub: 'user-1', role: 'admin', iss: env.JWT_ISSUER, aud: env.JWT_AUDIENCE })
    ).toString('base64url');
    await expect(verifyAccessToken(`${header}.${fakePayload}.${signature}`)).rejects.toThrow();

    // 2. alg: none attack
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    await expect(verifyAccessToken(`${noneHeader}.${fakePayload}.`)).rejects.toThrow();

    // 3. Expired token
    const expired = await new SignJWT({ role: 'customer', cinemaId: null })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setIssuer(env.JWT_ISSUER)
      .setAudience(env.JWT_AUDIENCE)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(env.JWT_ACCESS_SECRET));
    await expect(verifyAccessToken(expired)).rejects.toThrow();
  });

  it('hashes opaque refresh tokens with SHA-256 and builds strict cookie options', () => {
    const raw = generateOpaqueToken(32);
    expect(raw).toHaveLength(64);
    expect(hashToken(raw)).toHaveLength(64);
    expect(hashToken(raw)).not.toBe(raw);

    const cookieOpts = getRefreshCookieOptions();
    expect(cookieOpts).toMatchObject({
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
    });
  });
});

describe('RBAC, scopeToCinema & IDOR Protection (Section 3.1)', () => {
  it('authenticate rejects missing or malformed Authorization header with 401', async () => {
    const next1 = vi.fn();
    await authenticate(createMockReq(), {}, next1);
    expect(next1.mock.calls[0][0]).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });

    const next2 = vi.fn();
    await authenticate(createMockReq({ authorization: 'Basic abc' }), {}, next2);
    expect(next2.mock.calls[0][0]).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
  });

  it('authorize enforces role list and returns 403 for insufficient roles', () => {
    const adminOnly = authorize('admin');
    const nextForbidden = vi.fn();
    adminOnly(createMockReq({}, { id: 'u1', role: 'customer' }), {}, nextForbidden);
    expect(nextForbidden.mock.calls[0][0]).toMatchObject({ status: 403, code: 'FORBIDDEN' });

    const nextAllowed = vi.fn();
    adminOnly(createMockReq({}, { id: 'u2', role: 'admin' }), {}, nextAllowed);
    expect(nextAllowed).toHaveBeenCalledWith();
  });

  it('scopeToCinema isolates managers/staff to their assigned cinema and allows admin', async () => {
    const guard = scopeToCinema(() => 'cinema-b');

    const nextManagerB = vi.fn();
    await guard(createMockReq({}, { id: 'm1', role: 'manager', cinemaId: 'cinema-a' }), {}, nextManagerB);
    expect(nextManagerB.mock.calls[0][0]).toMatchObject({ status: 403, code: 'FORBIDDEN' });

    const nextAdmin = vi.fn();
    await guard(createMockReq({}, { id: 'a1', role: 'admin', cinemaId: null }), {}, nextAdmin);
    expect(nextAdmin).toHaveBeenCalledWith();

    const idorGuard = scopeToCinema(() => 'cinema-b', { notFoundOnMismatch: true });
    const nextIdor = vi.fn();
    await idorGuard(createMockReq({}, { id: 'm1', role: 'manager', cinemaId: 'cinema-a' }), {}, nextIdor);
    expect(nextIdor.mock.calls[0][0]).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('ensureResourceOwner returns 404 for another user resource (IDOR)', async () => {
    const ownerGuard = ensureResourceOwner(() => 'owner-1');
    const nextOther = vi.fn();
    await ownerGuard(createMockReq({}, { id: 'user-2', role: 'customer' }), {}, nextOther);
    expect(nextOther.mock.calls[0][0]).toMatchObject({ status: 404, code: 'NOT_FOUND' });

    const nextSelf = vi.fn();
    await ownerGuard(createMockReq({}, { id: 'owner-1', role: 'customer' }), {}, nextSelf);
    expect(nextSelf).toHaveBeenCalledWith();
  });

  it('verifyCookieOrigin rejects unknown Origin and Referer with 403', () => {
    const nextEvilOrigin = vi.fn();
    verifyCookieOrigin(createMockReq({ origin: 'https://evil.example' }), {}, nextEvilOrigin);
    expect(nextEvilOrigin.mock.calls[0][0]).toMatchObject({ status: 403, code: 'ORIGIN_DENIED' });

    const nextEvilReferer = vi.fn();
    verifyCookieOrigin(createMockReq({ referer: 'https://evil.example/form' }), {}, nextEvilReferer);
    expect(nextEvilReferer.mock.calls[0][0]).toMatchObject({ status: 403, code: 'ORIGIN_DENIED' });

    const nextValid = vi.fn();
    verifyCookieOrigin(createMockReq({ origin: 'http://localhost:5173' }), {}, nextValid);
    expect(nextValid).toHaveBeenCalledWith();
  });
});
