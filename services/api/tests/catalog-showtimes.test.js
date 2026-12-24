import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/auth/tokens.js';
import { AppError } from '../src/utils/errors.js';

const CINEMA_A = '11111111-1111-4111-8111-111111111101';
const CINEMA_B = '11111111-1111-4111-8111-111111111102';
const ROOM_A1 = '33333333-3333-4333-8333-333333333301';
const MOVIE_1 = '55555555-5555-4555-8555-555555555501';
const SHOWTIME_A = '66666666-6666-4666-8666-666666666601';
const SHOWTIME_B = '66666666-6666-4666-8666-666666666602';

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

describe('Catalog & Showtimes API (K2.1)', () => {
  let app;
  let adminToken;
  let managerAToken;
  let customerToken;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = createApp({ enableRateLimit: false });
    adminToken = await signAccessToken({ id: 'admin-1', role: 'admin', cinema_id: null });
    managerAToken = await signAccessToken({ id: 'mgr-a', role: 'manager', cinema_id: CINEMA_A });
    customerToken = await signAccessToken({ id: 'cust-1', role: 'customer', cinema_id: null });
  });

  it('lists cinemas and enforces Admin role for creating cinemas and rooms', async () => {
    mockCinemasService.listCinemas.mockResolvedValue({
      items: [{ id: CINEMA_A, name: 'CinemaHub Q5', city: 'TP. Hồ Chí Minh' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    const listRes = await request(app).get('/api/v1/cinemas?city=Hồ+Chí+Minh');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    // Customer cannot create cinema -> 403
    const forbiddenRes = await request(app)
      .post('/api/v1/cinemas')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Rạp Mới', address: '123 Lê Lợi, Q1', city: 'TP. Hồ Chí Minh' });
    expect(forbiddenRes.status).toBe(403);

    // Admin creates cinema -> 201
    mockCinemasService.createCinema.mockResolvedValue({
      id: CINEMA_B,
      name: 'Rạp Mới',
      slug: 'rap-moi',
      address: '123 Lê Lợi, Q1',
      city: 'TP. Hồ Chí Minh',
      isActive: true,
    });
    const createdCinema = await request(app)
      .post('/api/v1/cinemas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Rạp Mới', address: '123 Lê Lợi, Q1', city: 'TP. Hồ Chí Minh' });
    expect(createdCinema.status).toBe(201);

    // Admin creates room -> 201
    mockCinemasService.createRoom.mockResolvedValue({
      id: ROOM_A1,
      cinemaId: CINEMA_A,
      name: 'Phòng 01',
      format: 'IMAX',
      seatCount: 44,
    });
    const createdRoom = await request(app)
      .post(`/api/v1/cinemas/${CINEMA_A}/rooms`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Phòng 01', format: 'IMAX', totalRows: 6, totalCols: 8 });
    expect(createdRoom.status).toBe(201);
    expect(createdRoom.body.data.seatCount).toBe(44);
  });

  it('lists, searches, and enforces sort allowlist & pagination limits on movies', async () => {
    mockMoviesService.listMovies.mockResolvedValue({
      items: [{ id: MOVIE_1, title: 'Mai', slug: 'mai', status: 'now_showing' }],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });

    const listRes = await request(app).get('/api/v1/movies?status=now_showing&page=1&pageSize=10');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data[0].title).toBe('Mai');

    // SQL injection attempt in sortBy -> rejected by Zod 4 allowlist (422)
    const sqliSort = await request(app).get("/api/v1/movies?sortBy=id' OR 1=1 --");
    expect(sqliSort.status).toBe(422);

    // DoS pageSize > 100 -> rejected (422)
    const hugePage = await request(app).get('/api/v1/movies?pageSize=500');
    expect(hugePage.status).toBe(422);

    // Autocomplete search
    mockMoviesService.searchMovies.mockResolvedValue([{ id: MOVIE_1, title: 'Mai' }]);
    const searchRes = await request(app).get('/api/v1/movies/search?q=Mai&limit=5');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data[0].title).toBe('Mai');

    // Missing movie -> 404
    mockMoviesService.getMovieByIdOrSlug.mockRejectedValue(
      new AppError(404, 'MOVIE_NOT_FOUND', 'Không tìm thấy phim yêu cầu')
    );
    const notFoundRes = await request(app).get('/api/v1/movies/unknown-slug');
    expect(notFoundRes.status).toBe(404);
  });

  it('filters showtimes, returns seat map, and enforces scopeToCinema for managers', async () => {
    mockShowtimesService.listShowtimes.mockResolvedValue({
      items: [{ id: SHOWTIME_A, movieId: MOVIE_1, cinemaId: CINEMA_A, format: '2D' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    const listRes = await request(app).get(
      `/api/v1/showtimes?movieId=${MOVIE_1}&cinemaId=${CINEMA_A}&date=2026-12-20&format=2D&slot=evening`
    );
    expect(listRes.status).toBe(200);
    expect(mockShowtimesService.listShowtimes).toHaveBeenCalledWith(
      expect.objectContaining({
        movieId: MOVIE_1,
        cinemaId: CINEMA_A,
        date: '2026-12-20',
        format: '2D',
        slot: 'evening',
        upcomingOnly: true,
      })
    );

    mockShowtimesService.getShowtimeSeats.mockResolvedValue({
      showtimeId: SHOWTIME_A,
      roomName: 'Phòng 01',
      format: '2D',
      basePriceVnd: 95000,
      seats: [
        { id: 's1', seatCode: 'A1', seatType: 'standard', status: 'available', isHeldByMe: false, priceVnd: 95000 },
        { id: 's2', seatCode: 'C1', seatType: 'vip', status: 'held', isHeldByMe: true, priceVnd: 120000 },
      ],
    });
    const seatsRes = await request(app).get(`/api/v1/showtimes/${SHOWTIME_A}/seats?holdToken=CIN-HOLD`);
    expect(seatsRes.status).toBe(200);
    expect(seatsRes.body.data.seats[1].isHeldByMe).toBe(true);

    // Manager A tries to create showtime for Cinema B -> 403
    const crossCinemaCreate = await request(app)
      .post('/api/v1/showtimes')
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({
        movieId: MOVIE_1,
        cinemaId: CINEMA_B,
        roomId: ROOM_A1,
        startsAt: '2026-12-20T19:30:00+07:00',
        basePriceVnd: 95000,
      });
    expect(crossCinemaCreate.status).toBe(403);

    // Manager A creates showtime for own Cinema A -> 201
    mockShowtimesService.createShowtime.mockResolvedValue({
      id: SHOWTIME_A,
      cinemaId: CINEMA_A,
      status: 'on_sale',
    });
    const ownCreate = await request(app)
      .post('/api/v1/showtimes')
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({
        movieId: MOVIE_1,
        cinemaId: CINEMA_A,
        roomId: ROOM_A1,
        startsAt: '2026-12-20T19:30:00+07:00',
        basePriceVnd: 95000,
      });
    expect(ownCreate.status).toBe(201);

    // Manager A tries to update showtime of Cinema B -> 404 (IDOR protection)
    mockShowtimesService.getShowtimeCinemaId.mockResolvedValue(CINEMA_B);
    const crossUpdate = await request(app)
      .patch(`/api/v1/showtimes/${SHOWTIME_B}`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ status: 'started' });
    expect(crossUpdate.status).toBe(404);

    // Admin can update any cinema's showtime -> 200
    mockShowtimesService.updateShowtime.mockResolvedValue({ id: SHOWTIME_B, status: 'started' });
    const adminUpdate = await request(app)
      .patch(`/api/v1/showtimes/${SHOWTIME_B}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'started' });
    expect(adminUpdate.status).toBe(200);
    expect(adminUpdate.body.data.status).toBe('started');
  });
});
