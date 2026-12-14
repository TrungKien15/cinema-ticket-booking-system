import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/auth/tokens.js';
import { getUserProfile } from '../src/auth/auth.service.js';
import { listShowtimes, createShowtime, updateShowtime, getShowtimeCinemaId } from '../src/catalog/showtimes.service.js';

vi.mock('../src/auth/auth.service.js', () => ({ getUserProfile: vi.fn() }));
vi.mock('../src/catalog/showtimes.service.js', () => ({
  listShowtimes: vi.fn(), createShowtime: vi.fn(), updateShowtime: vi.fn(),
  getShowtimeCinemaId: vi.fn(), getShowtimeById: vi.fn(), getShowtimeSeats: vi.fn(),
}));
const cinemaId = '11111111-1111-4111-8111-111111111101';
const otherCinemaId = '11111111-1111-4111-8111-111111111102';
const id = '66666666-6666-4666-8666-666666666601';
const user = { id: '22222222-2222-4222-8222-222222222201', role: 'manager', status: 'active', cinemaId };
const data = { cinemaId, movieId: '55555555-5555-4555-8555-555555555501', roomId: '33333333-3333-4333-8333-333333333301', startsAt: '2026-12-20T19:30:00+07:00', basePriceVnd: 95000 };
const app = createApp({ enableRateLimit: false });
let token;
beforeEach(async () => {
  token = await signAccessToken({ id: user.id, role: 'admin' });
  vi.mocked(getUserProfile).mockReset().mockResolvedValue(user);
  vi.mocked(listShowtimes).mockReset().mockResolvedValue({ items: [], meta: { page: 1, total: 0 } });
  vi.mocked(createShowtime).mockReset().mockResolvedValue({ id });
  vi.mocked(updateShowtime).mockReset().mockResolvedValue({ id });
  vi.mocked(getShowtimeCinemaId).mockReset().mockResolvedValue(cinemaId);
});
describe('Admin scheduling API', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/v1/admin/showtimes')).status).toBe(401);
  });
  it('scopes the manager list on the server', async () => {
    expect((await request(app).get('/api/v1/admin/showtimes').auth(token, { type: 'bearer' })).status).toBe(200);
    expect(listShowtimes).toHaveBeenCalledWith(expect.objectContaining({ cinemaId, status: 'all' }));
  });
  it('rejects a foreign cinema filter', async () => {
    expect((await request(app).get(`/api/v1/admin/showtimes?cinemaId=${otherCinemaId}`).auth(token, { type: 'bearer' })).status).toBe(404);
    expect(listShowtimes).not.toHaveBeenCalled();
  });
  it('allows an administrator to view all cinemas', async () => {
    vi.mocked(getUserProfile).mockResolvedValue({ ...user, role: 'admin', cinemaId: null });
    const response = await request(app).get('/api/v1/admin/showtimes').auth(token, { type: 'bearer' });
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(listShowtimes).toHaveBeenCalledWith(expect.not.objectContaining({ cinemaId }));
  });
  it('creates an on-sale showtime in the assigned cinema', async () => {
    expect((await request(app).post('/api/v1/admin/showtimes').auth(token, { type: 'bearer' }).send(data)).status).toBe(201);
    expect(createShowtime).toHaveBeenCalledWith({ ...data, status: 'on_sale' });
  });
  it('blocks creating in another cinema', async () => {
    expect((await request(app).post('/api/v1/admin/showtimes').auth(token, { type: 'bearer' }).send({ ...data, cinemaId: otherCinemaId })).status).toBe(404);
    expect(createShowtime).not.toHaveBeenCalled();
  });
  it('blocks updating a foreign showtime', async () => {
    vi.mocked(getShowtimeCinemaId).mockResolvedValue(otherCinemaId);
    expect((await request(app).patch(`/api/v1/admin/showtimes/${id}`).auth(token, { type: 'bearer' }).send({ status: 'started' })).status).toBe(404);
    expect(updateShowtime).not.toHaveBeenCalled();
  });
  it('validates times and ticket price', async () => {
    expect((await request(app).post('/api/v1/admin/showtimes').auth(token, { type: 'bearer' }).send({ ...data, startsAt: 'invalid', basePriceVnd: -1 })).status).toBe(422);
    expect(createShowtime).not.toHaveBeenCalled();
  });
});
