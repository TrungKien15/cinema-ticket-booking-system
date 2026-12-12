import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/auth/tokens.js';
import { createApp } from '../src/app.js';
import { getUserProfile } from '../src/auth/auth.service.js';
import { listManagedCinemas, getManagedCinema } from '../src/admin/admin.service.js';

vi.mock('../src/auth/auth.service.js', () => ({ getUserProfile: vi.fn() }));
vi.mock('../src/admin/admin.service.js', () => ({ listManagedCinemas: vi.fn(), getManagedCinema: vi.fn() }));

const cinemaId = '10000000-0000-4000-8000-000000000001';
const user = { id: '20000000-0000-4000-8000-000000000001', email: 'admin@example.test', fullName: 'Nghĩa', phoneNumber: null, role: 'admin', cinemaId: null, status: 'active', emailVerifiedAt: null };
const cinema = { id: cinemaId, name: 'Cinema Quận 1', address: '123 Nguyễn Huệ', city: 'Hồ Chí Minh', isActive: true };
const app = createApp({ enableRateLimit: false });

async function call(path = '/api/v1/admin/context', role = 'admin') {
  const token = await signAccessToken({ id: user.id, role, cinema_id: cinemaId });
  return request(app).get(path).auth(token, { type: 'bearer' });
}

beforeEach(() => {
  vi.mocked(getUserProfile).mockReset().mockResolvedValue(user);
  vi.mocked(listManagedCinemas).mockReset().mockResolvedValue([cinema]);
  vi.mocked(getManagedCinema).mockReset().mockResolvedValue(cinema);
});

describe('Admin portal permissions', () => {
  it('requires a signed session', async () => {
    expect((await request(app).get('/api/v1/admin/context')).status).toBe(401);
    expect(listManagedCinemas).not.toHaveBeenCalled();
  });

  it('allows the administrator to list all cinemas', async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).toEqual({ user, cinemas: [cinema] });
    expect(listManagedCinemas).toHaveBeenCalledWith(user);
  });

  it('uses the current manager scope from the database', async () => {
    const manager = { ...user, role: 'manager', cinemaId };
    vi.mocked(getUserProfile).mockResolvedValue(manager);
    expect((await call()).status).toBe(200);
    expect(listManagedCinemas).toHaveBeenCalledWith(manager);
  });

  it.each(['customer', 'staff'])('rejects a current %s even with an old admin JWT', async (role) => {
    vi.mocked(getUserProfile).mockResolvedValue({ ...user, role });
    expect((await call()).status).toBe(403);
    expect(listManagedCinemas).not.toHaveBeenCalled();
  });

  it('rejects a locked administrator', async () => {
    vi.mocked(getUserProfile).mockResolvedValue({ ...user, status: 'locked' });
    expect((await call()).status).toBe(403);
  });

  it('rejects a manager without a cinema assignment', async () => {
    vi.mocked(getUserProfile).mockResolvedValue({ ...user, role: 'manager' });
    expect((await call()).status).toBe(403);
  });

  it('hides another cinema from the manager', async () => {
    vi.mocked(getUserProfile).mockResolvedValue({ ...user, role: 'manager', cinemaId });
    expect((await call('/api/v1/admin/cinemas/10000000-0000-4000-8000-000000000002')).status).toBe(404);
    expect(getManagedCinema).not.toHaveBeenCalled();
  });

  it('allows a manager to read the assigned cinema', async () => {
    vi.mocked(getUserProfile).mockResolvedValue({ ...user, role: 'manager', cinemaId });
    const response = await call(`/api/v1/admin/cinemas/${cinemaId}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(cinema);
  });

  it('allows an administrator to read a cinema across scopes', async () => {
    expect((await call(`/api/v1/admin/cinemas/${cinemaId}`)).status).toBe(200);
  });
});
