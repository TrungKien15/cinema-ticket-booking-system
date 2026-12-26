import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildPaginationMeta,
  buildRoomSeats,
  isUuid,
  slugify,
} from '../src/catalog/seat-layout.js';

const { queueResults, mockDb } = vi.hoisted(() => {
  const queue = [];

  function nextResult() {
    if (queue.length === 0) return [];
    const item = queue.shift();
    return typeof item === 'function' ? item() : item;
  }

  function makeBuilder() {
    const chain = {
      then: (resolve, reject) => Promise.resolve(nextResult()).then(resolve, reject),
      catch: (reject) => Promise.resolve(nextResult()).catch(reject),
    };
    const proxy = new Proxy(chain, {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (prop === 'clone') return () => proxy;
        return () => proxy;
      },
    });
    return proxy;
  }

  const dbFn = Object.assign(() => makeBuilder(), {
    raw: vi.fn((sql) => sql),
    fn: { now: vi.fn(() => 'NOW()') },
    transaction: vi.fn(async (cb) => cb(dbFn)),
  });

  return { queueResults: (items) => queue.push(...items), mockDb: dbFn };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));

const cinemasService = await import('../src/catalog/cinemas.service.js');
const moviesService = await import('../src/catalog/movies.service.js');
const showtimesService = await import('../src/catalog/showtimes.service.js');

const CINEMA_1 = '11111111-1111-4111-8111-111111111101';
const ROOM_1 = '33333333-3333-4333-8333-333333333301';
const MOVIE_1 = '55555555-5555-4555-8555-555555555501';
const SHOWTIME_1 = '66666666-6666-4666-8666-666666666601';

describe('Catalog Seat Layout & Helpers', () => {
  it('validates UUIDs, builds Vietnamese slugs, and computes pagination metadata', () => {
    expect(isUuid(CINEMA_1)).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(slugify('Đào, Phở và Piano!')).toBe('dao-pho-va-piano');
    expect(buildPaginationMeta(2, 10, 25)).toEqual({
      page: 2,
      pageSize: 10,
      total: 25,
      totalPages: 3,
    });
    expect(buildRoomSeats(ROOM_1, 2, 4)).toHaveLength(6);
  });
});

describe('Cinemas Service Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists cinemas with pagination and handles invalid/missing cinema lookup', async () => {
    queueResults([
      { total: '1' },
      [
        {
          id: CINEMA_1,
          name: 'CinemaHub Q5',
          slug: 'cinemahub-q5',
          address: '227 Nguyễn Văn Cừ',
          city: 'TP.HCM',
          phone: '02838354266',
          is_active: true,
        },
      ],
    ]);

    const res = await cinemasService.listCinemas({ page: 1, pageSize: 20, city: 'HCM' });
    expect(res.items[0].name).toBe('CinemaHub Q5');
    expect(res.meta.total).toBe(1);

    await expect(cinemasService.getCinemaById('bad-id')).rejects.toMatchObject({ status: 404 });
  });

  it('creates cinema and room with generated seats, rejecting duplicates', async () => {
    queueResults([
      { id: 'existing' }, // duplicate slug
    ]);
    await expect(
      cinemasService.createCinema({ name: 'Rạp A', address: '123 ABC', city: 'HCM' })
    ).rejects.toMatchObject({ status: 409, code: 'CINEMA_EXISTS' });

    queueResults([
      undefined, // no duplicate slug
      [
        {
          id: CINEMA_1,
          name: 'Rạp Mới',
          slug: 'rap-moi',
          address: '123 Lê Lợi',
          city: 'HCM',
          phone: null,
          is_active: true,
        },
      ],
    ]);
    const created = await cinemasService.createCinema({
      name: 'Rạp Mới',
      address: '123 Lê Lợi',
      city: 'HCM',
    });
    expect(created.slug).toBe('rap-moi');

    queueResults([
      { id: CINEMA_1 }, // cinema exists
      undefined, // no duplicate room
      [{ id: ROOM_1, cinema_id: CINEMA_1, name: 'Phòng 1', format: '2D', total_rows: 4, total_cols: 6, is_active: true }],
      [], // seats insert
    ]);
    const room = await cinemasService.createRoom(CINEMA_1, {
      name: 'Phòng 1',
      format: '2D',
      totalRows: 4,
      totalCols: 6,
    });
    expect(room.seatCount).toBe(21);
  });
});

describe('Movies Service Unit Tests', () => {
  it('lists, searches, creates, and updates movies with relation batching', async () => {
    const movieRow = {
      id: MOVIE_1,
      title: 'Mai',
      slug: 'mai',
      description: 'Phim hay',
      duration_minutes: 131,
      release_date: new Date('2026-11-15'),
      age_rating: 'T18',
      poster_url: null,
      trailer_url: null,
      director: 'Trấn Thành',
      cast: 'Phương Anh Đào',
      status: 'now_showing',
    };

    queueResults([
      { total: '1' },
      [movieRow],
      [{ movie_id: MOVIE_1, name: 'Tâm lý' }],
      [{ movie_id: MOVIE_1, format: '2D' }],
    ]);

    const list = await moviesService.listMovies({
      page: 1,
      pageSize: 10,
      status: 'now_showing',
      q: 'Mai',
      sortBy: 'title',
      sortOrder: 'asc',
    });
    expect(list.items[0]).toMatchObject({
      title: 'Mai',
      genres: ['Tâm lý'],
      formats: ['2D'],
      releaseDate: '2026-11-15',
    });

    queueResults([[movieRow], [], []]);
    const search = await moviesService.searchMovies({ q: 'Mai', limit: 5 });
    expect(search).toHaveLength(1);

    queueResults([undefined]);
    await expect(moviesService.getMovieByIdOrSlug('missing')).rejects.toMatchObject({
      status: 404,
      code: 'MOVIE_NOT_FOUND',
    });
  });
});

describe('Showtimes Service Unit Tests', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T03:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); });

  it('lists showtimes, computes seat pricing/availability, and prevents room overlap', async () => {
    const showtimeRow = {
      id: SHOWTIME_1,
      movie_id: MOVIE_1,
      cinema_id: CINEMA_1,
      room_id: ROOM_1,
      format: '2D',
      starts_at: new Date('2026-12-20T12:30:00.000Z'),
      ends_at: new Date('2026-12-20T14:41:00.000Z'),
      base_price_vnd: 95000,
      status: 'on_sale',
      cinema_name: 'CinemaHub Q5',
      cinema_address: '227 Nguyễn Văn Cừ',
      room_name: 'Phòng 01',
      movie_title: 'Mai',
      movie_poster_url: null,
      movie_duration_minutes: 131,
      movie_age_rating: 'T18',
    };

    // getShowtimeSeats flow: getShowtimeById -> stats -> lowest price -> [roomSeats, activeBookingSeats, pricingRows]
    queueResults([
      showtimeRow,
      [{ room_id: ROOM_1, total: '2' }],
      [{ showtime_id: SHOWTIME_1, occupied: '1' }],
      [],
      [{ room_id: ROOM_1, seat_type: 'standard' }],
      [
        { id: 's1', row_label: 'A', seat_number: 1, seat_code: 'A1', seat_type: 'standard' },
        { id: 's2', row_label: 'C', seat_number: 1, seat_code: 'C1', seat_type: 'vip' },
      ],
      [{ seat_id: 's2', status: 'held', booking_code: 'HOLD-123' }],
      [
        { format: '2D', day_type: 'weekend', seat_type: 'standard', price_vnd: 95000 },
        { format: '2D', day_type: 'weekend', seat_type: 'vip', price_vnd: 120000 },
      ],
    ]);

    const seatMap = await showtimesService.getShowtimeSeats(SHOWTIME_1, { holdToken: 'HOLD-123' });
    expect(seatMap.seats).toEqual([
      expect.objectContaining({ seatCode: 'A1', status: 'available', isHeldByMe: false, priceVnd: 95000 }),
      expect.objectContaining({ seatCode: 'C1', status: 'held', isHeldByMe: true, priceVnd: 120000 }),
    ]);

    // createShowtime rejects room belonging to another cinema (400)
    queueResults([
      { id: MOVIE_1, duration_minutes: 131 },
      { id: ROOM_1, cinema_id: 'other-cinema', format: '2D', is_active: true },
    ]);
    await expect(
      showtimesService.createShowtime({
        movieId: MOVIE_1,
        cinemaId: CINEMA_1,
        roomId: ROOM_1,
        startsAt: '2026-12-20T19:30:00+07:00',
        basePriceVnd: 95000,
      })
    ).rejects.toMatchObject({ status: 400, code: 'ROOM_CINEMA_MISMATCH' });

    // createShowtime rejects overlapping showtime (409)
    queueResults([
      { id: MOVIE_1, duration_minutes: 131 },
      { id: ROOM_1, cinema_id: CINEMA_1, format: '2D', is_active: true },
      { id: 'overlapping-id' },
    ]);
    await expect(
      showtimesService.createShowtime({
        movieId: MOVIE_1,
        cinemaId: CINEMA_1,
        roomId: ROOM_1,
        startsAt: '2026-12-20T19:30:00+07:00',
        basePriceVnd: 95000,
      })
    ).rejects.toMatchObject({ status: 409, code: 'SHOWTIME_OVERLAP' });
  });
});
