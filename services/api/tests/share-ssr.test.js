import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/errors.js';

const mockGetMovieByIdOrSlug = vi.fn();

vi.mock('../src/catalog/movies.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getMovieByIdOrSlug: mockGetMovieByIdOrSlug,
  };
});

const { createApp } = await import('../src/app.js');

describe('SSR Share Route (K2.2 - GET /share/movies/:id)', () => {
  const app = createApp({ enableRateLimit: false });

  beforeEach(() => {
    mockGetMovieByIdOrSlug.mockReset();
  });

  it('renders dynamic Open Graph HTML and escapes XSS payloads in movie fields', async () => {
    mockGetMovieByIdOrSlug.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555501',
      slug: 'mai',
      title: 'Mai <script>alert(1)</script>',
      description: 'Mô tả có "dấu nháy" & <img src=x onerror=alert(2)>',
      durationMinutes: 131,
      ageRating: 'T18',
      posterUrl: 'https://cdn.cinema.vn/posters/mai.jpg',
      genres: ['Tâm lý', 'Tình cảm'],
    });

    const res = await request(app).get('/share/movies/mai');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('og:title');
    expect(res.text).toContain('og:description');
    expect(res.text).toContain('og:image');
    expect(res.text).toContain('og:url');
    expect(res.text).toContain('/movies/mai');
    expect(res.text).not.toContain('<script>alert(1)</script>');
    expect(res.text).not.toContain('<img src=x');
    expect(res.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('resolves relative posterUrl against CLIENT_URL for og:image', async () => {
    mockGetMovieByIdOrSlug.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555501',
      slug: 'mai',
      title: 'Mai',
      description: 'Mô tả phim Mai',
      durationMinutes: 131,
      ageRating: 'T18',
      posterUrl: '/posters/mai.svg',
      genres: ['Tâm lý'],
    });

    const res = await request(app).get('/share/movies/mai');

    expect(res.status).toBe(200);
    expect(res.text).toMatch(/<meta property="og:image" content="https?:\/\/[^"]+\/posters\/mai\.svg" \/>/);
  });

  it('returns 404 HTML when movie does not exist', async () => {
    mockGetMovieByIdOrSlug.mockRejectedValue(
      new AppError(404, 'MOVIE_NOT_FOUND', 'Không tìm thấy phim yêu cầu')
    );

    const res = await request(app).get('/share/movies/non-existent');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('Không tìm thấy phim');
  });
});
