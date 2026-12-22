import { beforeEach, describe, expect, it, vi } from 'vitest';

const CINEMA_A = '11111111-1111-4111-8111-111111111101';
const CINEMA_B = '11111111-1111-4111-8111-111111111102';
const ROOM_1 = '33333333-3333-4333-8333-333333333301';
const MOVIE_1 = '55555555-5555-4555-8555-555555555501';
const PRICING_1 = '88888888-8888-4888-8888-888888888801';

const { state, mockDb, catalogMocks } = vi.hoisted(() => {
  const store = {
    cinemas: [],
    rooms: [],
    pricingRules: [],
    concessions: [],
    movies: [],
    genres: [],
    movieGenres: [],
    showtimes: [],
    duplicateError: false,
  };

  function makeQuery(table) {
    let criteria = {};
    let countMode = false;
    const inChecks = [];
    const bare = (k) => (k.includes('.') ? k.split('.').pop() : k);

    const rowsFor = () => {
      if (table.startsWith('cinemas')) return store.cinemas;
      if (table.startsWith('rooms')) return store.rooms;
      if (table.startsWith('pricing_rules')) return store.pricingRules;
      if (table.startsWith('concessions')) return store.concessions;
      if (table.startsWith('movies')) return store.movies;
      if (table.startsWith('genres')) return store.genres;
      if (table.startsWith('movie_genres')) return store.movieGenres;
      if (table.startsWith('showtimes')) return store.showtimes;
      return [];
    };

    const match = (row) => {
      const cOk = Object.entries(criteria).every(([k, v]) => {
        const key = bare(k);
        if (v && v.__ilike) return String(row[key] || '').toLowerCase().includes(v.__ilike);
        return row[k] === v || row[key] === v;
      });
      const inOk = inChecks.every(([col, vals]) => vals.includes(row[col] ?? row[bare(col)]));
      return cOk && inOk;
    };

    const builder = {
      join() { return builder; },
      where(arg1, arg2, arg3) {
        if (typeof arg1 === 'object' && arg1 !== null) criteria = { ...criteria, ...arg1 };
        else if (arg2 === 'ilike' && arg3 !== undefined) criteria[arg1] = { __ilike: String(arg3).replace(/%/g, '').toLowerCase() };
        else if (arg2 !== undefined) criteria[arg1] = arg2;
        return builder;
      },
      whereIn(col, vals) {
        inChecks.push([col, vals]);
        return builder;
      },
      select() { return builder; },
      orderBy() { return builder; },
      limit() { return builder; },
      offset() { return builder; },
      forUpdate() { return builder; },
      clone() { return builder; },
      count() {
        countMode = true;
        return builder;
      },
      async first() {
        if (countMode) return { total: rowsFor().filter(match).length };
        const found = rowsFor().find(match);
        return found ? { ...found } : undefined;
      },
      insert(payload) {
        if (store.duplicateError) {
          const err = new Error('duplicate');
          err.code = '23505';
          return { returning: async () => { throw err; } };
        }
        if (Array.isArray(payload)) {
          rowsFor().push(...payload);
          return Promise.resolve(payload);
        }
        const row = { id: PRICING_1, ...payload };
        rowsFor().push(row);
        return { returning: async () => [{ id: row.id }] };
      },
      async del() {
        const tableRows = rowsFor();
        let removed = 0;
        for (let i = tableRows.length - 1; i >= 0; i -= 1) {
          if (match(tableRows[i])) {
            tableRows.splice(i, 1);
            removed += 1;
          }
        }
        return removed;
      },
      update(fields) {
        if (store.duplicateError) {
          const err = new Error('duplicate');
          err.code = '23505';
          return { returning: async () => { throw err; } };
        }
        const matched = rowsFor().filter(match);
        matched.forEach((r) => Object.assign(r, fields));
        return {
          returning: async () => matched.map((r) => ({ id: r.id })),
          then: (res, rej) => Promise.resolve(matched.length).then(res, rej),
        };
      },
      then(res, rej) {
        return Promise.resolve(rowsFor().filter(match).map((r) => ({ ...r }))).then(res, rej);
      },
    };
    return builder;
  }

  const db = Object.assign((table) => makeQuery(table), {
    transaction: async (cb) => cb((table) => makeQuery(table)),
  });

  const mocks = {
    createRoom: vi.fn(async (cinemaId, data) => ({ id: ROOM_1, cinemaId, ...data })),
    listMovies: vi.fn(async (q) => ({ items: [{ id: MOVIE_1, title: 'Mai', status: q.status }], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } })),
    createMovie: vi.fn(async (data) => ({ id: MOVIE_1, ...data })),
    updateMovie: vi.fn(async (id, data) => ({ id, ...data })),
  };

  return { state: store, mockDb: db, catalogMocks: mocks };
});

vi.mock('../src/config/db.js', () => ({ db: mockDb }));
vi.mock('../src/catalog/cinemas.service.js', () => ({ createRoom: catalogMocks.createRoom }));
vi.mock('../src/catalog/movies.service.js', () => ({
  listMovies: catalogMocks.listMovies,
  createMovie: catalogMocks.createMovie,
  updateMovie: catalogMocks.updateMovie,
}));

const { getManagedCinema, listManagedCinemas } = await import('../src/admin/admin.service.js');
const { listAdminCatalog, saveAdminCatalog, assignMovieGenres } = await import('../src/admin/admin-catalog.service.js');

describe('admin.service & admin-catalog.service (K2.5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.cinemas = [
      { id: CINEMA_A, name: 'CinemaHub Q5', address: '227 NVC', city: 'HCM', is_active: true },
      { id: CINEMA_B, name: 'CinemaHub HN', address: '241 XT', city: 'HN', is_active: true },
    ];
    state.rooms = [
      { id: ROOM_1, name: 'Phòng 01', cinema_id: CINEMA_A, format: '2D', is_active: true },
    ];
    state.pricingRules = [
      { id: PRICING_1, name: '2D Thường', format: '2D', seat_type: 'standard', day_type: 'weekday', price_vnd: 85000, is_active: true },
    ];
    state.concessions = [
      { id: PRICING_1, name: 'Combo Solo', description: 'Bắp + Nước', price_vnd: 79000, image_url: null, is_active: true },
    ];
    state.movies = [{ id: MOVIE_1, title: 'Mai' }];
    state.genres = [{ id: CINEMA_A, name: 'Tâm lý', slug: 'tam-ly' }];
    state.movieGenres = [];
    state.showtimes = [];
    state.duplicateError = false;
  });

  it('lists managed cinemas filtered by role and loads a single managed cinema', async () => {
    const adminList = await listManagedCinemas({ role: 'admin' });
    expect(adminList).toHaveLength(2);

    const mgrList = await listManagedCinemas({ role: 'manager', cinemaId: CINEMA_A });
    expect(mgrList).toHaveLength(1);
    expect(mgrList[0].id).toBe(CINEMA_A);

    const single = await getManagedCinema(CINEMA_B);
    expect(single.name).toBe('CinemaHub HN');
  });

  it('lists admin movies, rooms, and pricing with validation and scoping', async () => {
    const movies = await listAdminCatalog('movies', { role: 'admin' }, { status: 'now_showing', page: 1, pageSize: 20 });
    expect(movies.items).toHaveLength(1);

    await expect(
      listAdminCatalog('movies', { role: 'admin' }, { status: 'active', page: 1, pageSize: 20 })
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      listAdminCatalog('rooms', { role: 'manager', cinemaId: CINEMA_A }, { status: 'bogus', page: 1, pageSize: 20 })
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      listAdminCatalog('rooms', { role: 'manager', cinemaId: CINEMA_A }, { status: 'all', format: 'all', cinemaId: CINEMA_B, page: 1, pageSize: 20 })
    ).rejects.toMatchObject({ status: 404 });

    const rooms = await listAdminCatalog(
      'rooms',
      { role: 'manager', cinemaId: CINEMA_A },
      { status: 'active', format: '2D', q: 'Phòng', page: 1, pageSize: 20 }
    );
    expect(rooms.items).toHaveLength(1);

    const pricing = await listAdminCatalog(
      'pricing',
      { role: 'admin' },
      { status: 'active', format: '2D', q: 'Thường', page: 1, pageSize: 20 }
    );
    expect(pricing.items).toHaveLength(1);
  });

  it('saves admin movies, pricing, and scoped rooms while enforcing RBAC, format lock, and duplicate errors', async () => {
    const admin = { role: 'admin' };
    const manager = { role: 'manager', cinemaId: CINEMA_A };

    await expect(saveAdminCatalog('movies', manager, null, { title: 'X' })).rejects.toMatchObject({ status: 403 });
    await expect(saveAdminCatalog('movies', admin, 'not-a-uuid', {})).rejects.toMatchObject({ status: 404 });

    await saveAdminCatalog('movies', admin, null, { title: 'Phim Mới' });
    await saveAdminCatalog('movies', admin, MOVIE_1, { title: 'Phim Sửa' });
    expect(catalogMocks.createMovie).toHaveBeenCalledTimes(1);
    expect(catalogMocks.updateMovie).toHaveBeenCalledTimes(1);

    const createdPrice = await saveAdminCatalog('pricing', admin, null, {
      name: 'IMAX VIP',
      format: 'IMAX',
      seatType: 'vip',
      dayType: 'weekend',
      priceVnd: 185000,
      isActive: true,
    });
    expect(createdPrice).toEqual({ id: PRICING_1 });

    await saveAdminCatalog('pricing', admin, PRICING_1, {
      name: '2D Thường Update',
      format: '2D',
      seatType: 'standard',
      dayType: 'weekday',
      priceVnd: 90000,
      isActive: true,
    });

    await expect(
      saveAdminCatalog('pricing', admin, '99999999-9999-4999-8999-999999999999', {
        name: 'Missing',
        format: '2D',
        seatType: 'standard',
        dayType: 'weekday',
        priceVnd: 90000,
        isActive: true,
      })
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      saveAdminCatalog('rooms', manager, null, { cinemaId: CINEMA_B, name: 'Out of scope' })
    ).rejects.toMatchObject({ status: 404 });

    await saveAdminCatalog('rooms', manager, null, { cinemaId: CINEMA_A, name: 'Phòng 02', format: '2D', totalRows: 5, totalCols: 6 });
    expect(catalogMocks.createRoom).toHaveBeenCalledTimes(1);

    state.showtimes = [{ id: 'st-1', room_id: ROOM_1 }];
    await expect(
      saveAdminCatalog('rooms', manager, ROOM_1, { format: 'IMAX' })
    ).rejects.toMatchObject({ status: 409, code: 'ROOM_IN_USE' });

    const updatedRoom = await saveAdminCatalog('rooms', manager, ROOM_1, { name: 'Phòng 01 VIP', isActive: false });
    expect(updatedRoom).toEqual({ id: ROOM_1 });
    expect(state.rooms[0].name).toBe('Phòng 01 VIP');

    state.duplicateError = true;
    await expect(
      saveAdminCatalog('pricing', admin, null, {
        name: 'Dup',
        format: '2D',
        seatType: 'standard',
        dayType: 'weekday',
        priceVnd: 85000,
        isActive: true,
      })
    ).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_CATALOG' });
  });

  it('lists/saves admin combos and assigns movie genres with validation', async () => {
    const admin = { role: 'admin' };
    const combos = await listAdminCatalog('combos', admin, { status: 'active', format: 'all', q: 'Solo', page: 1, pageSize: 20 });
    expect(combos.items).toHaveLength(1);

    const created = await saveAdminCatalog('combos', admin, null, {
      name: 'Combo Couple',
      description: '2 nước + 1 bắp lớn',
      priceVnd: 139000,
      imageUrl: '',
      isActive: true,
    });
    expect(created).toEqual({ id: PRICING_1 });

    await saveAdminCatalog('combos', admin, PRICING_1, { priceVnd: 145000 });
    expect(state.concessions[0].price_vnd).toBe(145000);

    await expect(
      saveAdminCatalog('combos', admin, '99999999-9999-4999-8999-999999999999', { priceVnd: 10000 })
    ).rejects.toMatchObject({ status: 404 });

    const assigned = await assignMovieGenres(MOVIE_1, [CINEMA_A, CINEMA_A]);
    expect(assigned).toEqual({ id: MOVIE_1, genreIds: [CINEMA_A] });
    expect(state.movieGenres).toEqual([{ movie_id: MOVIE_1, genre_id: CINEMA_A }]);

    await expect(assignMovieGenres('not-uuid', [CINEMA_A])).rejects.toMatchObject({ status: 404 });
    await expect(assignMovieGenres('99999999-9999-4999-8999-999999999999', [CINEMA_A])).rejects.toMatchObject({ status: 404 });
    await expect(assignMovieGenres(MOVIE_1, [CINEMA_B])).rejects.toMatchObject({ status: 422, code: 'INVALID_GENRES' });
  });
});
