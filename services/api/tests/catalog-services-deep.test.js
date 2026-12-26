import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CINEMA_A = '11111111-1111-4111-8111-111111111101';
const CINEMA_B = '11111111-1111-4111-8111-111111111102';
const ROOM_1 = '33333333-3333-4333-8333-333333333301';
const ROOM_2 = '33333333-3333-4333-8333-333333333302';
const GENRE_1 = '44444444-4444-4444-8444-444444444401';
const MOVIE_1 = '55555555-5555-4555-8555-555555555501';
const SHOWTIME_1 = '66666666-6666-4666-8666-666666666601';
const SEAT_1 = '77777777-7777-4777-8777-777777777701';
const SEAT_2 = '77777777-7777-4777-8777-777777777702';

const { state, mockDb } = vi.hoisted(() => {
  const store = {
    cinemas: [],
    rooms: [],
    seats: [],
    genres: [],
    movies: [],
    movieGenres: [],
    showtimes: [],
    bookingSeats: [],
    bookings: [],
    pricingRules: [],
  };

  function makeQuery(rawTable) {
    const table = rawTable.split(/\s+as\s+/i)[0];
    let criteria = {};
    const notCriteria = [];
    const inChecks = [];
    const ilikeChecks = [];
    let countMode = false;
    let groupCol = null;
    let distinctMode = false;
    let isOrCallback = false;

    const bare = (col) => (col.includes('.') ? col.split('.').pop() : col);

    const rowsFor = () => {
      if (table === 'cinemas') return store.cinemas;
      if (table === 'rooms') return store.rooms;
      if (table === 'seats') return store.seats;
      if (table === 'genres') return store.genres;
      if (table === 'movies') return store.movies;
      if (table === 'movie_genres') return store.movieGenres;
      if (table === 'showtimes') return store.showtimes;
      if (table === 'booking_seats') return store.bookingSeats;
      if (table === 'pricing_rules') return store.pricingRules;
      return [];
    };

    const match = (row) => {
      const cOk = Object.entries(criteria).every(([k, v]) => {
        const key = bare(k);
        return row[k] === v || row[key] === v;
      });
      const nOk = notCriteria.every(([k, v]) => row[bare(k)] !== v);
      const inOk = inChecks.every(([col, vals]) => vals.includes(row[col] ?? row[bare(col)]));
      const ilikeOk =
        ilikeChecks.length === 0 ||
        ilikeChecks.every(([col, needle]) => String(row[bare(col)] || '').toLowerCase().includes(needle));
      return cOk && nOk && inOk && (isOrCallback ? true : ilikeOk);
    };

    const decorateJoin = (row) => {
      if (table === 'movie_genres') {
        const g = store.genres.find((x) => x.id === row.genre_id) ?? {};
        return { ...row, id: g.id, name: g.name, slug: g.slug };
      }
      if (table === 'showtimes') {
        const c = store.cinemas.find((x) => x.id === row.cinema_id) ?? {};
        const r = store.rooms.find((x) => x.id === row.room_id) ?? {};
        const m = store.movies.find((x) => x.id === row.movie_id) ?? {};
        return {
          ...row,
          cinema_name: c.name,
          cinema_address: c.address,
          room_name: r.name,
          movie_title: m.title,
          movie_poster_url: m.poster_url,
          movie_duration_minutes: m.duration_minutes,
          movie_age_rating: m.age_rating,
        };
      }
      if (table === 'booking_seats') {
        const b = store.bookings.find((x) => x.id === row.booking_id) ?? {};
        return { ...row, booking_code: b.booking_code, hold_token: b.hold_token };
      }
      return row;
    };

    const builder = {
      join() { return builder; },
      where(arg1, arg2, arg3) {
        if (typeof arg1 === 'function') {
          isOrCallback = true;
          return builder;
        }
        if (typeof arg1 === 'object' && arg1 !== null) criteria = { ...criteria, ...arg1 };
        else if (arg2 === 'ilike' && arg3 !== undefined) {
          ilikeChecks.push([arg1, String(arg3).replace(/%/g, '').toLowerCase()]);
        } else if (arg2 !== '<' && arg2 !== '>' && arg2 !== undefined) {
          criteria[arg1] = arg2;
        }
        return builder;
      },
      andWhere(arg1, arg2) {
        if (arg2 !== '<' && arg2 !== '>' && arg2 !== undefined) criteria[arg1] = arg2;
        return builder;
      },
      whereNot(col, val) {
        notCriteria.push([col, val]);
        return builder;
      },
      whereIn(col, vals) {
        inChecks.push([col, vals]);
        return builder;
      },
      whereRaw() { return builder; },
      orWhere() { return builder; },
      distinct() {
        distinctMode = true;
        return builder;
      },
      groupBy(col) {
        groupCol = bare(col);
        return builder;
      },
      count(obj) {
        countMode = obj;
        return builder;
      },
      orderBy() { return builder; },
      forUpdate() { return builder; },
      limit() { return builder; },
      offset() { return builder; },
      clone() { return builder; },
      select() { return builder; },
      async first() {
        if (countMode) return { total: rowsFor().filter(match).length };
        const found = rowsFor().find(match);
        return found ? decorateJoin({ ...found }) : undefined;
      },
      insert(payload) {
        const list = Array.isArray(payload) ? payload : [payload];
        const inserted = list.map((item, idx) => {
          const defaultId =
            table === 'cinemas' ? CINEMA_B :
            table === 'rooms' ? ROOM_2 :
            table === 'movies' ? MOVIE_1 :
            table === 'showtimes' ? SHOWTIME_1 :
            `${table}-${rowsFor().length + idx + 1}`;
          const row = { id: item.id || defaultId, ...item };
          rowsFor().push(row);
          return { ...row };
        });
        return {
          returning: async () => inserted,
          then: (res, rej) => Promise.resolve(inserted).then(res, rej),
        };
      },
      update(fields) {
        const matched = rowsFor().filter(match);
        matched.forEach((r) => Object.assign(r, fields));
        return {
          returning: async () => matched.map((r) => ({ ...r })),
          then: (res, rej) => Promise.resolve(matched.length).then(res, rej),
        };
      },
      async del() {
        if (table === 'movie_genres') {
          const before = store.movieGenres.length;
          store.movieGenres = store.movieGenres.filter((r) => !match(r));
          return before - store.movieGenres.length;
        }
        return 0;
      },
      then(res, reject) {
        const filtered = rowsFor().filter(match).map((r) => decorateJoin({ ...r }));
        if (countMode && groupCol) {
          const counts = new Map();
          for (const row of filtered) {
            counts.set(row[groupCol], (counts.get(row[groupCol]) ?? 0) + 1);
          }
          const keyName = Object.keys(countMode)[0];
          const grouped = [...counts.entries()].map(([val, total]) => ({
            [groupCol]: val,
            [keyName]: total,
          }));
          return Promise.resolve(grouped).then(res, reject);
        }
        if (distinctMode) {
          return Promise.resolve(filtered).then(res, reject);
        }
        return Promise.resolve(filtered).then(res, reject);
      },
    };
    return builder;
  }

  const db = Object.assign((table) => makeQuery(table), {
    transaction: async (cb) => cb((table) => makeQuery(table)),
    fn: { now: () => new Date() },
  });

  return { state: store, mockDb: db };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));

const cinemasService = await import('../src/catalog/cinemas.service.js');
const moviesService = await import('../src/catalog/movies.service.js');
const showtimesService = await import('../src/catalog/showtimes.service.js');

describe('Catalog Services Deep Unit Tests (K2.5)', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T03:00:00Z') });
    state.cinemas = [
      { id: CINEMA_A, name: 'CinemaHub Q5', slug: 'cinemahub-q5', address: '227 NVC', city: 'TP. Hồ Chí Minh', phone: '028', is_active: true },
    ];
    state.rooms = [
      { id: ROOM_1, cinema_id: CINEMA_A, name: 'Phòng 01', format: '2D', total_rows: 2, total_cols: 2, is_active: true },
    ];
    state.seats = [
      { id: SEAT_1, room_id: ROOM_1, row_label: 'A', seat_number: 1, seat_code: 'A1', seat_type: 'standard', is_active: true },
      { id: SEAT_2, room_id: ROOM_1, row_label: 'A', seat_number: 2, seat_code: 'A2', seat_type: 'vip', is_active: true },
    ];
    state.genres = [{ id: GENRE_1, name: 'Tâm lý', slug: 'tam-ly' }];
    state.movies = [
      {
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
      },
    ];
    state.movieGenres = [{ movie_id: MOVIE_1, genre_id: GENRE_1 }];
    state.showtimes = [
      {
        id: SHOWTIME_1,
        movie_id: MOVIE_1,
        cinema_id: CINEMA_A,
        room_id: ROOM_1,
        format: '2D',
        starts_at: new Date('2026-12-20T12:30:00.000Z'),
        ends_at: new Date('2026-12-20T14:41:00.000Z'),
        base_price_vnd: 95000,
        status: 'on_sale',
      },
    ];
    state.bookings = [{ id: 'bk-1', booking_code: 'CIN001', hold_token: 'tok-1' }];
    state.bookingSeats = [{ booking_id: 'bk-1', showtime_id: SHOWTIME_1, seat_id: SEAT_2, status: 'held' }];
    state.pricingRules = [];
  });

  it('covers cinemasService list, detail, create, update, rooms, and seats', async () => {
    const listed = await cinemasService.listCinemas({ page: 1, pageSize: 10, city: 'Hồ Chí Minh', includeInactive: false });
    expect(listed.items).toHaveLength(1);

    await expect(cinemasService.getCinemaById('bad-id')).rejects.toMatchObject({ status: 404 });
    const detail = await cinemasService.getCinemaById(CINEMA_A);
    expect(detail.rooms).toHaveLength(1);

    await expect(cinemasService.createCinema({ name: 'CinemaHub Q5', slug: 'cinemahub-q5', address: 'X', city: 'HCM' }))
      .rejects.toMatchObject({ status: 409 });

    const createdCinema = await cinemasService.createCinema({ name: 'CinemaHub Q7', address: '100 NVL', city: 'HCM' });
    expect(createdCinema.slug).toBe('cinemahub-q7');

    const updatedCinema = await cinemasService.updateCinema(CINEMA_A, { phone: '028999999' });
    expect(updatedCinema.phone).toBe('028999999');
    await expect(cinemasService.updateCinema('99999999-9999-4999-8999-999999999999', { city: 'HN' }))
      .rejects.toMatchObject({ status: 404 });

    expect(await cinemasService.listRoomsByCinema(CINEMA_A)).toHaveLength(1);
    await expect(cinemasService.createRoom(CINEMA_A, { name: 'Phòng 01', format: '2D', totalRows: 4, totalCols: 4 }))
      .rejects.toMatchObject({ status: 409 });

    const room = await cinemasService.createRoom(CINEMA_A, { name: 'Phòng IMAX', format: 'IMAX', totalRows: 2, totalCols: 2 });
    expect(room.seatCount).toBe(3); // Row A: 2 standard + Row B (back row): 1 couple seat

    const updatedSeats = await cinemasService.updateRoomSeats(ROOM_1, [{ seatCode: 'A1', seatType: 'vip', isActive: false }]);
    expect(updatedSeats.seats[0].seatType).toBe('vip');
  });

  it('covers moviesService genres, list, search, detail, create, and update', async () => {
    expect(await moviesService.listGenres()).toHaveLength(1);

    const listRes = await moviesService.listMovies({ page: 1, pageSize: 10, status: 'now_showing', q: 'Mai', sortBy: 'title', sortOrder: 'asc' });
    expect(listRes.items[0].genres).toEqual(['Tâm lý']);

    const searchRes = await moviesService.searchMovies({ q: 'Mai', limit: 5 });
    expect(searchRes).toHaveLength(1);

    expect((await moviesService.getMovieByIdOrSlug('mai')).id).toBe(MOVIE_1);
    // The pricing rule wins over the base price of the showtime (20/12/2026 is a Sunday).
    expect(listRes.items[0].minPriceVnd).toBe(95000);
    state.pricingRules = [{ format: '2D', seat_type: 'standard', day_type: 'weekend', price_vnd: 88000, is_active: true }];
    expect((await moviesService.getMovieByIdOrSlug('mai')).minPriceVnd).toBe(88000);
    await expect(moviesService.getMovieByIdOrSlug('missing-slug')).rejects.toMatchObject({ status: 404 });

    await expect(moviesService.createMovie({ title: 'Mai', slug: 'mai', durationMinutes: 120, releaseDate: '2026-12-01' }))
      .rejects.toMatchObject({ status: 409 });

    state.movies = [];
    const createdMovie = await moviesService.createMovie({
      title: 'Đào Phở',
      durationMinutes: 100,
      releaseDate: '2026-12-20',
      genreIds: [GENRE_1],
    });
    expect(createdMovie.slug).toBe('dao-pho');

    const updated = await moviesService.updateMovie(createdMovie.id, { title: 'Đào Phở Mới', genreIds: [] });
    expect(updated.title).toBe('Đào Phở Mới');
    expect(updated.genres).toEqual([]);
  });

  it('covers showtimesService filters, seatMap, overlap detection, and updates', async () => {
    const listed = await showtimesService.listShowtimes({
      page: 1,
      pageSize: 10,
      movieId: MOVIE_1,
      cinemaId: CINEMA_A,
      date: '2026-12-20',
      format: '2D',
      slot: 'evening',
    });
    expect(listed.items[0].availableSeats).toBe(1);
    expect(listed.items[0].minPriceVnd).toBe(95000);

    const seats = await showtimesService.getShowtimeSeats(SHOWTIME_1, { holdToken: 'tok-1' });
    expect(seats.seats).toHaveLength(2);
    expect(seats.seats[1]).toMatchObject({ status: 'held', isHeldByMe: true });
    expect(seats.seats[0].priceVnd).toBe(95000);

    expect(await showtimesService.getShowtimeCinemaId(SHOWTIME_1)).toBe(CINEMA_A);
    expect(await showtimesService.getShowtimeCinemaId('bad-uuid')).toBeNull();

    await expect(
      showtimesService.createShowtime({
        movieId: MOVIE_1,
        cinemaId: CINEMA_B,
        roomId: ROOM_1,
        startsAt: '2026-12-21T12:00:00+07:00',
        basePriceVnd: 95000,
      })
    ).rejects.toMatchObject({ status: 400, code: 'ROOM_CINEMA_MISMATCH' });

    await expect(
      showtimesService.createShowtime({
        movieId: MOVIE_1,
        cinemaId: CINEMA_A,
        roomId: ROOM_1,
        startsAt: '2026-12-20T19:30:00+07:00',
        basePriceVnd: 95000,
      })
    ).rejects.toMatchObject({ status: 409, code: 'SHOWTIME_OVERLAP' });

    state.showtimes = [];
    const createdSt = await showtimesService.createShowtime({
      movieId: MOVIE_1,
      cinemaId: CINEMA_A,
      roomId: ROOM_1,
      startsAt: '2026-12-22T19:30:00+07:00',
      basePriceVnd: 100000,
    });
    expect(createdSt.format).toBe('2D');

    vi.setSystemTime('2026-12-22T19:00:00+07:00');
    const updatedSt = await showtimesService.updateShowtime(createdSt.id, { status: 'started', basePriceVnd: 120000 });
    expect(updatedSt.status).toBe('started');
    await expect(
      showtimesService.updateShowtime(createdSt.id, {
        startsAt: '2026-12-22T19:30:00+07:00',
        endsAt: '2026-12-22T18:00:00+07:00',
      })
    ).rejects.toMatchObject({ status: 409, code: 'SHOWTIME_STARTED' });

    state.showtimes[0].status = 'on_sale';
    vi.setSystemTime('2026-12-22T12:00:00+07:00');
    await expect(
      showtimesService.updateShowtime(createdSt.id, {
        startsAt: '2026-12-22T19:30:00+07:00',
        endsAt: '2026-12-22T18:00:00+07:00',
      })
    ).rejects.toMatchObject({ status: 422 });
  });
});
