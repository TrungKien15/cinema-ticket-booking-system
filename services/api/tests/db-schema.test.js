import { describe, it, expect, vi } from 'vitest';
import knexConfig from '../knexfile.js';
import * as m1 from '../src/db/migrations/202612020001_create_cinemas_and_users.js';
import * as m2 from '../src/db/migrations/202612020002_create_rooms_and_seats.js';
import * as m3 from '../src/db/migrations/202612020003_create_movies_and_showtimes.js';
import * as m4 from '../src/db/migrations/202612020004_create_concessions_and_bookings.js';
import * as m5 from '../src/db/migrations/202612110001_add_seat_holds_and_webhook_events.js';
import { buildRoomSeats, seed } from '../src/db/seeds/01_initial_core_data.js';
import { seedIfEmpty } from '../scripts/seed-if-empty.js';

function createChainableColumnMock() {
  const chain = new Proxy(
    {},
    {
      get(target, prop) {
        if (prop === 'then') return undefined;
        return () => chain;
      },
    }
  );
  return chain;
}

function createMockKnex() {
  const createdTables = [];
  const droppedTables = [];
  const rawStatements = [];
  const insertedData = {};
  const deletedTables = [];

  const tableBuilder = () => {
    const col = createChainableColumnMock();
    return new Proxy(
      {},
      {
        get(target, prop) {
          if (prop === 'then') return undefined;
          return () => col;
        },
      }
    );
  };

  const alteredTables = [];
  const schema = {
    createTable: vi.fn(async (name, cb) => {
      createdTables.push(name);
      cb(tableBuilder());
    }),
    alterTable: vi.fn(async (name, cb) => {
      alteredTables.push(name);
      cb(tableBuilder());
    }),
    dropTableIfExists: vi.fn(async (name) => {
      droppedTables.push(name);
    }),
  };

  const trxFn = (tableName) => ({
    del: vi.fn(async () => {
      deletedTables.push(tableName);
    }),
    insert: vi.fn(async (rows) => {
      insertedData[tableName] = rows;
    }),
  });

  const knexMock = Object.assign(trxFn, {
    schema,
    raw: vi.fn(async (sql) => {
      rawStatements.push(sql);
      return sql;
    }),
    fn: {
      now: vi.fn(() => 'NOW()'),
    },
    transaction: vi.fn(async (cb) => cb(trxFn)),
  });

  return { knexMock, createdTables, alteredTables, droppedTables, rawStatements, insertedData, deletedTables };
}

describe('Core DB Knex Configuration', () => {
  it('defines development, test, and production environments with statement_timeout', () => {
    for (const envName of ['development', 'test', 'production']) {
      expect(knexConfig[envName]).toBeDefined();
      expect(knexConfig[envName].client).toBe('pg');
      expect(typeof knexConfig[envName].pool.afterCreate).toBe('function');

      const mockConn = { query: vi.fn((sql, cb) => cb(null)) };
      const done = vi.fn();
      knexConfig[envName].pool.afterCreate(mockConn, done);

      expect(mockConn.query).toHaveBeenCalledWith(
        "SET statement_timeout = 5000; SET TIME ZONE 'Asia/Ho_Chi_Minh';",
        expect.any(Function)
      );
      expect(done).toHaveBeenCalledWith(null, mockConn);
    }
  });
});

describe('Core DB Migrations', () => {
  it('creates all 16 core tables across migrations 001-005 and drops them cleanly on rollback', async () => {
    const { knexMock, createdTables, alteredTables, droppedTables, rawStatements } = createMockKnex();

    await m1.up(knexMock);
    await m2.up(knexMock);
    await m3.up(knexMock);
    await m4.up(knexMock);
    await m5.up(knexMock);

    expect(createdTables).toEqual([
      'cinemas',
      'users',
      'refresh_tokens',
      'email_verification_tokens',
      'rooms',
      'seats',
      'genres',
      'movies',
      'movie_genres',
      'pricing_rules',
      'showtimes',
      'concessions',
      'bookings',
      'booking_seats',
      'booking_concessions',
      'processed_webhook_events',
    ]);
    expect(alteredTables).toContain('bookings');

    expect(rawStatements.some((sql) => sql.includes('idx_booking_seats_active_unique'))).toBe(true);

    await m5.down(knexMock);
    await m4.down(knexMock);
    await m3.down(knexMock);
    await m2.down(knexMock);
    await m1.down(knexMock);

    expect(droppedTables).toEqual([...createdTables].reverse());
  });
});

describe('Core DB Seeds & Seat Layout Helper', () => {
  it('buildRoomSeats generates standard, vip, and couple seats accurately', () => {
    const seats = buildRoomSeats('room-1', 6, 8);
    // Rows A, B (standard: 16), C, D, E (vip: 24), F (couple: 4) = 44 seats
    expect(seats.length).toBe(44);
    expect(seats.filter((s) => s.seat_type === 'standard').length).toBe(16);
    expect(seats.filter((s) => s.seat_type === 'vip').length).toBe(24);
    expect(seats.filter((s) => s.seat_type === 'couple').length).toBe(4);
    expect(seats[0]).toMatchObject({ room_id: 'room-1', row_label: 'A', seat_number: 1, seat_code: 'A1' });
    expect(seats[seats.length - 1]).toMatchObject({ row_label: 'F', seat_number: 4, seat_code: 'F4', seat_type: 'couple' });
  });

  it('seed populates all core reference tables idempotently inside a transaction', async () => {
    const { knexMock, insertedData, deletedTables } = createMockKnex();

    await seed(knexMock);

    expect(deletedTables.length).toBe(15);
    expect(insertedData.cinemas).toHaveLength(2);
    expect(insertedData.users.map((u) => u.role)).toEqual(['admin', 'manager', 'staff', 'customer']);
    expect(insertedData.rooms).toHaveLength(3);
    expect(insertedData.seats.length).toBeGreaterThan(100);
    expect(insertedData.movies).toHaveLength(4);
    expect(insertedData.showtimes).toHaveLength(4);
    expect(insertedData.pricing_rules.every((r) => r.price_vnd > 0)).toBe(true);
    expect(insertedData.concessions).toHaveLength(2);
  });

  it('seedIfEmpty seeds only when cinemas and users are empty', async () => {
    const emptyKnex = Object.assign(
      () => ({ first: vi.fn(async () => undefined) }),
      { seed: { run: vi.fn(async () => []) } }
    );
    await expect(seedIfEmpty(emptyKnex)).resolves.toEqual({ seeded: true });
    expect(emptyKnex.seed.run).toHaveBeenCalledTimes(1);

    const populatedKnex = Object.assign(
      (table) => ({ first: vi.fn(async () => (table === 'users' ? { id: 'u1' } : undefined)) }),
      { seed: { run: vi.fn(async () => []) } }
    );
    await expect(seedIfEmpty(populatedKnex)).resolves.toEqual({ seeded: false });
    expect(populatedKnex.seed.run).not.toHaveBeenCalled();
  });
});
