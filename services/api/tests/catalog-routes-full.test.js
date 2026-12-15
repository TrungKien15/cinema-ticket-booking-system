import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/auth/tokens.js';

const CINEMA_A = '11111111-1111-4111-8111-111111111101';
const ROOM_1 = '33333333-3333-4333-8333-333333333301';
const MOVIE_1 = '55555555-5555-4555-8555-555555555501';
const SHOWTIME_1 = '66666666-6666-4666-8666-666666666601';

const mockCinemasService = {
  listCinemas: vi.fn(),
  getCinemaById: vi.fn(),
  createCinema: vi.fn(),
  updateCinema: vi.fn(),
  listRoomsByCinema: vi.fn(),
  createRoom: vi.fn(),
  getRoomSeats: vi.fn(),
  updateRoomSeats: vi.fn(),
};

const mockMoviesService = {
  listGenres: vi.fn(),
  listMovies: vi.fn(),
  searchMovies: vi.fn(),
  getMovieByIdOrSlug: vi.fn(),
  createMovie: vi.fn(),
  updateMovie: vi.fn(),
};

const mockShowtimesService = {
  listShowtimes: vi.fn(),
  getShowtimeById: vi.fn(),
  getShowtimeSeats: vi.fn(),
  getShowtimeCinemaId: vi.fn(),
  createShowtime: vi.fn(),
  updateShowtime: vi.fn(),
};

vi.mock('../src/catalog/cinemas.service.js', () => mockCinemasService);
vi.mock('../src/catalog/movies.service.js', () => mockMoviesService);
vi.mock('../src/catalog/showtimes.service.js', () => mockShowtimesService);

const { createApp } = await import('../src/app.js');

describe('Catalog HTTP Routes Complete Coverage (K2.5)', () => {
  let app;
  let adminToken;
  let customerToken;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = createApp({ enableRateLimit: false });
    adminToken = await signAccessToken({ id: 'admin-1', role: 'admin', cinema_id: null });
    customerToken = await signAccessToken({ id: 'cust-1', role: 'customer', cinema_id: null });
  });

  it('handles cinema detail, update, rooms listing, and room seat layout updates', async () => {
    mockCinemasService.getCinemaById.mockResolvedValue({ id: CINEMA_A, name: 'CinemaHub Q5', rooms: [] });
    expect((await request(app).get(`/api/v1/cinemas/${CINEMA_A}`)).status).toBe(200);

    mockCinemasService.updateCinema.mockResolvedValue({ id: CINEMA_A, city: 'Hà Nội' });
    expect(
      (
        await request(app)
          .patch(`/api/v1/cinemas/${CINEMA_A}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ city: 'Hà Nội' })
      ).status
    ).toBe(200);

    mockCinemasService.listRoomsByCinema.mockResolvedValue([{ id: ROOM_1, name: 'Phòng 01' }]);
    expect((await request(app).get(`/api/v1/cinemas/${CINEMA_A}/rooms`)).status).toBe(200);

    mockCinemasService.getRoomSeats.mockResolvedValue({ room: { id: ROOM_1 }, seats: [] });
    expect((await request(app).get(`/api/v1/rooms/${ROOM_1}/seats`)).status).toBe(200);

    // Non-admin cannot modify room seat layout
    expect(
      (
        await request(app)
          .put(`/api/v1/rooms/${ROOM_1}/seats`)
          .set('Authorization', `Bearer ${customerToken}`)
          .send({ seats: [{ seatCode: 'A1', seatType: 'vip', isActive: true }] })
      ).status
    ).toBe(403);

    mockCinemasService.updateRoomSeats.mockResolvedValue({ room: { id: ROOM_1 }, seats: [{ seatCode: 'A1', seatType: 'vip' }] });
    const putSeats = await request(app)
      .put(`/api/v1/rooms/${ROOM_1}/seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: [{ seatCode: 'A1', seatType: 'vip', isActive: true }] });
    expect(putSeats.status).toBe(200);
    expect(putSeats.body.data.seats[0].seatType).toBe('vip');
  });

  it('handles genres, movie detail/create/update, and showtime detail', async () => {
    mockMoviesService.listGenres.mockResolvedValue([{ id: 'g1', name: 'Hành động', slug: 'hanh-dong' }]);
    expect((await request(app).get('/api/v1/genres')).status).toBe(200);

    mockMoviesService.getMovieByIdOrSlug.mockResolvedValue({ id: MOVIE_1, title: 'Mai', slug: 'mai' });
    expect((await request(app).get('/api/v1/movies/mai')).status).toBe(200);

    mockMoviesService.createMovie.mockResolvedValue({ id: MOVIE_1, title: 'Phim Mới' });
    const createMovie = await request(app)
      .post('/api/v1/movies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Phim Mới', durationMinutes: 120, releaseDate: '2026-12-25', ageRating: 'T13' });
    expect(createMovie.status).toBe(201);

    mockMoviesService.updateMovie.mockResolvedValue({ id: MOVIE_1, title: 'Phim Đã Sửa' });
    const updateMovie = await request(app)
      .patch(`/api/v1/movies/${MOVIE_1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Phim Đã Sửa' });
    expect(updateMovie.status).toBe(200);

    mockShowtimesService.getShowtimeById.mockResolvedValue({ id: SHOWTIME_1, format: '2D' });
    expect((await request(app).get(`/api/v1/showtimes/${SHOWTIME_1}`)).status).toBe(200);
  });
});
