import { beforeEach, describe, expect, it, vi } from 'vitest';
const { results, mockDb } = vi.hoisted(() => {
  const results = [];
  const query = () => {
    const builder = new Proxy({ then: (resolve, reject) => Promise.resolve(results.shift()).then(resolve, reject) }, {
      get: (target, key) => key in target ? target[key] : () => builder,
    });
    return builder;
  };
  const mockDb = Object.assign(query, { transaction: async (run) => run(mockDb), fn: { now: () => 'NOW()' } });
  return { results, mockDb };
});
vi.mock('../src/config/db.js', () => ({ db: mockDb }));
import { createShowtime, updateShowtime } from '../src/catalog/showtimes.service.js';
const id = '66666666-6666-4666-8666-666666666601';
const roomId = '33333333-3333-4333-8333-333333333301';
const existing = { id, room_id: roomId, starts_at: '2026-12-20T12:30:00Z', ends_at: '2026-12-20T14:30:00Z', status: 'on_sale' };
function current(status = 'on_sale') { results.push({ room_id: roomId }, { id: roomId }, { ...existing, status }); }
beforeEach(() => { results.length = 0; });
describe('Showtime lifecycle and scheduling', () => {
  it('advances from on_sale to started', async () => {
    current();
    results.push(1, { ...existing, status: 'started' }, [], []);
    expect((await updateShowtime(id, { status: 'started' })).status).toBe('started');
  });
  it.each([
    ['on_sale', 'completed'], ['started', 'on_sale'], ['completed', 'on_sale'], ['cancelled', 'started'],
  ])('rejects transition from %s to %s', async (from, to) => {
    current(from);
    await expect(updateShowtime(id, { status: to })).rejects.toMatchObject({ status: 409, code: 'INVALID_SHOWTIME_TRANSITION' });
  });
  it('prevents changing time after a showtime has started', async () => {
    current('started');
    await expect(updateShowtime(id, { startsAt: '2026-12-21T12:30:00Z' })).rejects.toMatchObject({ status: 409 });
  });
  it('rejects a reschedule overlapping another showtime', async () => {
    current(); results.push({ id: 'another-showtime' });
    await expect(updateShowtime(id, { startsAt: '2026-12-20T12:00:00Z' })).rejects.toMatchObject({ status: 409, code: 'SHOWTIME_OVERLAP' });
  });
  it('rejects creating a format unsupported by the room', async () => {
    results.push({ id: 'movie', duration_minutes: 90 }, { id: roomId, cinema_id: 'cinema', format: '2D', is_active: true });
    await expect(createShowtime({ movieId: 'movie', cinemaId: 'cinema', roomId, format: 'IMAX', startsAt: '2026-12-20T12:30:00Z', basePriceVnd: 95000 }))
      .rejects.toMatchObject({ status: 422, code: 'ROOM_FORMAT_MISMATCH' });
  });
});
