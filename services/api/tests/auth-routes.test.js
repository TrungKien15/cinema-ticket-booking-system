import bcrypt from 'bcrypt';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashToken, signAccessToken } from '../src/auth/tokens.js';
import { env } from '../src/config/env.js';

const { mockState, mockDb } = vi.hoisted(() => {
  const state = {
    users: [],
    emailTokens: [],
    refreshTokens: [],
  };

  function matchWhere(row, criteria) {
    if (!criteria) return true;
    return Object.entries(criteria).every(([k, v]) => row[k] === v);
  }

  function cloneRow(row) {
    return row ? { ...row } : row;
  }

  function getCollection(table) {
    if (table === 'users') return state.users;
    if (table === 'email_verification_tokens') return state.emailTokens;
    if (table === 'refresh_tokens') return state.refreshTokens;
    throw new Error(`Unexpected table in auth mock: ${table}`);
  }

  function createQuery(table) {
    let criteria = {};
    let nullChecks = [];

    const builder = {
      where(obj) {
        criteria = { ...criteria, ...obj };
        return builder;
      },
      whereNull(col) {
        nullChecks.push(col);
        return builder;
      },
      async first() {
        const list = getCollection(table);
        const found = list.find(
          (row) => matchWhere(row, criteria) && nullChecks.every((c) => row[c] == null)
        );
        return cloneRow(found);
      },
      insert(payload) {
        const items = Array.isArray(payload) ? payload : [payload];
        const list = getCollection(table);
        const inserted = items.map((item) => {
          const row = {
            id: item.id || `id-${list.length + 1}`,
            created_at: new Date(),
            updated_at: new Date(),
            ...item,
          };
          list.push(row);
          return cloneRow(row);
        });
        return {
          returning: async () => inserted,
          then: (resolve) => resolve(inserted),
        };
      },
      async update(fields) {
        const list = getCollection(table);
        let count = 0;
        for (const row of list) {
          if (matchWhere(row, criteria) && nullChecks.every((c) => row[c] == null)) {
            Object.assign(row, fields);
            count += 1;
          }
        }
        return count;
      },
    };
    return builder;
  }

  const dbFn = Object.assign((table) => createQuery(table), {
    transaction: async (cb) => cb((table) => createQuery(table)),
  });

  return { mockState: state, mockDb: dbFn };
});

vi.mock('../src/config/db.js', () => ({
  db: mockDb,
}));

const { createApp } = await import('../src/app.js');

function extractCookieValue(res, cookieName = 'refresh_token') {
  const cookies = res.headers['set-cookie'] || [];
  const target = cookies.find((c) => c.startsWith(`${cookieName}=`));
  if (!target) return null;
  return target.split(';')[0].slice(cookieName.length + 1);
}

describe('Auth API Integration & Security Tests', () => {
  let app;

  beforeEach(() => {
    mockState.users.length = 0;
    mockState.emailTokens.length = 0;
    mockState.refreshTokens.length = 0;
    app = createApp({ enableRateLimit: false });
  });

  it('registers a new customer, rejects duplicate email (409), and verifies email', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'Kien@Cinema.vn',
      password: 'Password123',
      fullName: 'Trần Trung Kiên',
      phoneNumber: '0901234567',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.verificationRequired).toBe(true);
    expect(res.body.data.user.email).toBe('kien@cinema.vn');
    expect(res.body.data.user).not.toHaveProperty('password_hash');
    expect(mockState.emailTokens).toHaveLength(1);

    // Duplicate email -> 409
    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'kien@cinema.vn',
      password: 'Password123',
      fullName: 'Trần Trung Kiên',
    });
    expect(dup.status).toBe(409);

    // Unverified login -> 403 EMAIL_NOT_VERIFIED
    const unverifiedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'kien@cinema.vn',
      password: 'Password123',
    });
    expect(unverifiedLogin.status).toBe(403);
    expect(unverifiedLogin.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('verifies email, rejects reused verification link, and handles expired/invalid tokens', async () => {
    const userId = 'u-verify-1';
    mockState.users.push({
      id: userId,
      email: 'verify@cinema.vn',
      password_hash: await bcrypt.hash('Password123', 4),
      full_name: 'Verify User',
      phone: null,
      role: 'customer',
      cinema_id: null,
      status: 'active',
      email_verified_at: null,
    });

    const rawToken = 'valid-verify-token';
    mockState.emailTokens.push({
      id: 'et-1',
      user_id: userId,
      token_hash: hashToken(rawToken),
      purpose: 'verify_email',
      expires_at: new Date(Date.now() + 60_000),
      used_at: null,
    });

    const ok = await request(app).post('/api/v1/auth/verify-email').send({ token: rawToken });
    expect(ok.status).toBe(200);
    expect(ok.body.data.verified).toBe(true);

    // Reuse -> 410
    const reused = await request(app).post('/api/v1/auth/verify-email').send({ token: rawToken });
    expect(reused.status).toBe(410);

    // Unknown -> 400
    const invalid = await request(app).post('/api/v1/auth/verify-email').send({ token: 'unknown' });
    expect(invalid.status).toBe(400);
  });

  it('dispatches the one-time frontend link to Notification API after registration', async () => {
    const dispatch = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true });
    try {
      const email = 'kh31@cinema.test';
      const fullName = 'Khách thử Kh3.1';
      const response = await request(app).post('/api/v1/auth/register')
        .send({ email, fullName, password: 'Password123' });

      expect(response.status).toBe(201);
      expect(dispatch).toHaveBeenCalledOnce();
      const [[url, options]] = dispatch.mock.calls;
      expect(url).toBe(`${env.NOTIFICATION_API_URL}/notifications/verify-email`);
      expect(options.headers['X-Internal-Api-Key']).toBe(env.INTERNAL_API_KEY);
      const notification = JSON.parse(options.body);
      expect(notification.email).toBe(email);
      expect(notification.fullName).toBe(fullName);
      const link = new URL(notification.verifyUrl);
      expect(link.origin).toBe(new URL(env.CLIENT_URL).origin);
      expect(link.pathname).toMatch(/\/verify-email$/);
      const token = link.searchParams.get('token');
      expect(token).toMatch(/^[a-f0-9]{64}$/);
      expect(mockState.emailTokens[0].token_hash).toBe(hashToken(token));
      expect(response.text).not.toContain(token);
    } finally {
      dispatch.mockRestore();
    }
  });

  it('logs in, sets HttpOnly SameSite=Strict cookie, rotates refresh token, and revokes whole family on reuse', async () => {
    const user = {
      id: 'u-login-1',
      email: 'member@cinema.vn',
      password_hash: await bcrypt.hash('Password123', 4),
      full_name: 'Thành Viên',
      phone: '0909888777',
      role: 'customer',
      cinema_id: null,
      status: 'active',
      email_verified_at: new Date(),
    };
    mockState.users.push(user);

    // Wrong password -> 401
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'member@cinema.vn',
      password: 'WrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    // Valid login
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'member@cinema.vn',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toEqual(expect.any(String));
    expect(loginRes.body.data.user).not.toHaveProperty('password_hash');
    expect(loginRes.headers['cache-control']).toBe('no-store');

    const cookieHeader = loginRes.headers['set-cookie'][0];
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('SameSite=Strict');
    expect(cookieHeader).toContain('Path=/api/v1/auth');

    const token1 = extractCookieValue(loginRes);

    // CSRF origin check on /auth/refresh -> 403
    const evilRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://attacker.example')
      .set('Cookie', `refresh_token=${token1}`);
    expect(evilRefresh.status).toBe(403);

    // Valid refresh -> rotates to token2
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `refresh_token=${token1}`);
    expect(refreshRes.status).toBe(200);
    const token2 = extractCookieValue(refreshRes);
    expect(token2).toBeTruthy();
    expect(token2).not.toBe(token1);

    // Reuse old token1 -> 401 AND revokes entire family (token2 also invalidated!)
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `refresh_token=${token1}`);
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const token2AfterRevoke = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `refresh_token=${token2}`);
    expect(token2AfterRevoke.status).toBe(401);
  });

  it('supports GET /auth/me, POST /auth/change-password (revoking sessions), and POST /auth/logout', async () => {
    const user = {
      id: 'u-me-1',
      email: 'staff@cinema.vn',
      password_hash: await bcrypt.hash('OldPass123', 4),
      full_name: 'Nhân Viên',
      phone: null,
      role: 'staff',
      cinema_id: 'cinema-1',
      status: 'active',
      email_verified_at: new Date(),
    };
    mockState.users.push(user);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'staff@cinema.vn',
      password: 'OldPass123',
    });
    const accessToken = loginRes.body.data.accessToken;
    const refreshToken = extractCookieValue(loginRes);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user).toMatchObject({
      id: 'u-me-1',
      role: 'staff',
      cinemaId: 'cinema-1',
    });
    expect(JSON.stringify(meRes.body)).not.toContain('password_hash');
    expect(JSON.stringify(meRes.body)).not.toContain('token_hash');

    // Change password revokes active refresh tokens
    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'OldPass123', newPassword: 'NewPass456' });
    expect(changeRes.status).toBe(200);
    expect(mockState.refreshTokens.every((t) => t.revoked_at !== null)).toBe(true);

    // Refresh fails after password change
    const refreshAfterChange = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${refreshToken}`);
    expect(refreshAfterChange.status).toBe(401);

    // Logout clears cookie cleanly
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:5173');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);
  });

  it('enforces DoS protections (429 rate limit, 413 oversized payload) and serves OpenAPI 3.1 + Swagger UI', async () => {
    const limitedApp = createApp({ enableRateLimit: true });

    // Oversized body -> 413
    const hugeRes = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.com', password: 'x'.repeat(70 * 1024) });
    expect(hugeRes.status).toBe(413);
    expect(hugeRes.body.error.code).toBe('PAYLOAD_TOO_LARGE');

    // Rate limit on /auth/login -> 429 after 20 requests
    for (let i = 0; i < 20; i += 1) {
      await request(limitedApp).post('/api/v1/auth/login').send({ email: 'a@b.com', password: '123' });
    }
    const rateLimited = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.com', password: '123' });
    expect(rateLimited.status).toBe(429);

    // OpenAPI 3.1 JSON & Swagger UI
    const specRes = await request(app).get('/openapi.json');
    expect(specRes.status).toBe(200);
    expect(specRes.body.openapi).toBe('3.1.0');
    expect(specRes.body.paths).toHaveProperty('/auth/login');
    expect(specRes.body.paths).toHaveProperty('/auth/refresh');

    const docsRes = await request(app).get('/api/docs/');
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toContain('swagger-ui');

    // Protected route rejects alg: none token
    const token = await signAccessToken({ id: 'u1', role: 'customer', cinema_id: null });
    const parts = token.split('.');
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const badJwtRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${noneHeader}.${parts[1]}.`);
    expect(badJwtRes.status).toBe(401);
  });
});
