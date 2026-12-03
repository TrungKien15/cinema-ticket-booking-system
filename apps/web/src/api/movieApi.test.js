import { describe, it, expect } from 'vitest';
import { getMovies, searchMovies } from './movieApi';

describe('movieApi.getMovies', () => {
  it('returns all movies when no filters provided', async () => {
    const movies = await getMovies();
    expect(movies.length).toBe(10);
  });

  it('filters movies by status now_showing', async () => {
    const movies = await getMovies({ status: 'now_showing' });
    expect(movies.length).toBe(6);
    expect(movies.every((m) => m.status === 'now_showing')).toBe(true);
  });

  it('filters movies by status upcoming', async () => {
    const movies = await getMovies({ status: 'upcoming' });
    expect(movies.length).toBe(4);
    expect(movies.every((m) => m.status === 'upcoming')).toBe(true);
  });

  it('filters movies by title keyword (case-insensitive)', async () => {
    const movies = await getMovies({ q: 'thám tử kiên' });
    expect(movies).toHaveLength(1);
    expect(movies[0].id).toBe('mov-002');
  });

  it('filters movies by actor name in cast', async () => {
    const movies = await getMovies({ q: 'Thái Hòa' });
    expect(movies).toHaveLength(1);
    expect(movies[0].id).toBe('mov-001');
  });

  it('filters movies by director name', async () => {
    const movies = await getMovies({ q: 'Denis Villeneuve' });
    expect(movies).toHaveLength(1);
    expect(movies[0].id).toBe('mov-004');
  });

  it('filters movies by genre', async () => {
    const movies = await getMovies({ q: 'Hoạt hình' });
    expect(movies.length).toBeGreaterThanOrEqual(2);
    expect(movies.every((m) => m.genres.includes('Hoạt hình'))).toBe(true);
  });

  it('combines status and query filters and returns empty when no match', async () => {
    const matched = await getMovies({ status: 'upcoming', q: 'Avatar' });
    expect(matched).toHaveLength(1);
    expect(matched[0].id).toBe('mov-008');

    const empty = await getMovies({ status: 'now_showing', q: 'Avatar' });
    expect(empty).toHaveLength(0);
  });
});

describe('movieApi.searchMovies', () => {
  it('returns empty array when query has fewer than 2 characters', async () => {
    expect(await searchMovies('')).toEqual([]);
    expect(await searchMovies('a')).toEqual([]);
    expect(await searchMovies('  ')).toEqual([]);
  });

  it('finds movies by title or actor and respects limit', async () => {
    const byActor = await searchMovies('Thái Hòa');
    expect(byActor).toHaveLength(1);
    expect(byActor[0].id).toBe('mov-001');

    const limited = await searchMovies('a', 2);
    expect(limited).toEqual([]);

    const multi = await searchMovies('Gia đình', 2);
    expect(multi.length).toBeLessThanOrEqual(2);
    expect(multi.length).toBeGreaterThan(0);
  });
});
