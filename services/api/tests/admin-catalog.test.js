import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/auth/tokens.js';
import { getUserProfile } from '../src/auth/auth.service.js';
import { assignMovieGenres, listAdminCatalog, saveAdminCatalog } from '../src/admin/admin-catalog.service.js';

vi.mock('../src/auth/auth.service.js', () => ({ getUserProfile: vi.fn() }));
vi.mock('../src/admin/admin-catalog.service.js', () => ({
  assignMovieGenres: vi.fn(),
  listAdminCatalog: vi.fn(),
  saveAdminCatalog: vi.fn(),
}));
const app = createApp({ enableRateLimit: false });
const user = { id: '20000000-0000-4000-8000-000000000001', role: 'admin', status: 'active', cinemaId: '10000000-0000-4000-8000-000000000001' };
let token;
beforeEach(async () => {
  token = await signAccessToken({ id: user.id, role: 'admin' });
  vi.mocked(getUserProfile).mockReset().mockResolvedValue(user);
  vi.mocked(listAdminCatalog).mockReset().mockResolvedValue({ items: [], meta: { page: 2, pageSize: 10, total: 0, totalPages: 0 } });
  vi.mocked(saveAdminCatalog).mockReset().mockResolvedValue({ id: user.id });
  vi.mocked(assignMovieGenres).mockReset().mockResolvedValue({ id: user.id, genreIds: [] });
});
describe('Admin catalog boundary', () => {
  it('rejects unauthenticated requests', async () => {
    expect((await request(app).get('/api/v1/admin/movies')).status).toBe(401);
  });
  it.each(['movies', 'rooms', 'pricing', 'combos'])('passes pagination, search and filters for %s', async (resource) => {
    const response = await request(app).get(`/api/v1/admin/${resource}?page=2&pageSize=10&q=Mai&format=2D`).auth(token, { type: 'bearer' });
    expect(response.status).toBe(200);
    expect(listAdminCatalog).toHaveBeenCalledWith(resource, user, expect.objectContaining({ page: 2, q: 'Mai', format: '2D' }));
    expect(response.headers['cache-control']).toBe('no-store');
  });
  it('rejects invalid pagination', async () => {
    const response = await request(app).get('/api/v1/admin/rooms?pageSize=999').auth(token, { type: 'bearer' });
    expect(response.status).toBe(422);
    expect(listAdminCatalog).not.toHaveBeenCalled();
  });
  it.each(['movies', 'pricing', 'combos'])('forbids manager writes to %s', async (resource) => {
    vi.mocked(getUserProfile).mockResolvedValue({ ...user, role: 'manager' });
    expect((await request(app).post(`/api/v1/admin/${resource}`).auth(token, { type: 'bearer' }).send({})).status).toBe(403);
    expect(saveAdminCatalog).not.toHaveBeenCalled();
  });
  it('validates positive prices', async () => {
    const response = await request(app).post('/api/v1/admin/pricing').auth(token, { type: 'bearer' })
      .send({ name: '2D', format: '2D', seatType: 'standard', dayType: 'weekday', priceVnd: -1, isActive: true });
    expect(response.status).toBe(422);
  });
  it('lets a manager create a room through the scoped service', async () => {
    const manager = { ...user, role: 'manager' };
    vi.mocked(getUserProfile).mockResolvedValue(manager);
    const data = { cinemaId: user.cinemaId, name: 'Phòng 3', format: '2D', totalRows: 4, totalCols: 5, isActive: true };
    expect((await request(app).post('/api/v1/admin/rooms').auth(token, { type: 'bearer' }).send(data)).status).toBe(201);
    expect(saveAdminCatalog).toHaveBeenCalledWith('rooms', manager, undefined, data);
  });

  it('lets an admin create/update combos and assign movie genres', async () => {
    const comboPayload = { name: 'Combo Bắp Đôi', description: '2 nước + 1 bắp lớn', priceVnd: 129000, imageUrl: '', isActive: true };
    const created = await request(app).post('/api/v1/admin/combos').auth(token, { type: 'bearer' }).send(comboPayload);
    expect(created.status).toBe(201);
    expect(saveAdminCatalog).toHaveBeenCalledWith('combos', user, undefined, comboPayload);

    const updated = await request(app).patch(`/api/v1/admin/combos/${user.id}`).auth(token, { type: 'bearer' }).send({ priceVnd: 139000 });
    expect(updated.status).toBe(200);
    expect(saveAdminCatalog).toHaveBeenCalledWith('combos', user, user.id, { priceVnd: 139000 });

    const genreId = '70000000-0000-4000-8000-000000000001';
    vi.mocked(assignMovieGenres).mockResolvedValue({ id: user.id, genreIds: [genreId] });
    const genresRes = await request(app)
      .put(`/api/v1/admin/movies/${user.id}/genres`)
      .auth(token, { type: 'bearer' })
      .send({ genreIds: [genreId] });
    expect(genresRes.status).toBe(200);
    expect(genresRes.body.data).toEqual({ id: user.id, genreIds: [genreId] });
    expect(assignMovieGenres).toHaveBeenCalledWith(user.id, [genreId]);

    vi.mocked(getUserProfile).mockResolvedValue({ ...user, role: 'manager' });
    const mgrGenres = await request(app)
      .put(`/api/v1/admin/movies/${user.id}/genres`)
      .auth(token, { type: 'bearer' })
      .send({ genreIds: [genreId] });
    expect(mgrGenres.status).toBe(403);
  });
});
