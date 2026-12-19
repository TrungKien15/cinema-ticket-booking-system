import { describe, expect, it } from 'vitest';
import { buildPgConnection, parseAllowedOrigins } from '../src/index.js';

describe('Network & Cloud security helpers (K3.3 / K3.2)', () => {
  it('parses CORS origins cleanly, trims trailing slashes, and rejects wildcard "*"', () => {
    expect(
      parseAllowedOrigins('http://localhost:3000/, https://cinema.vercel.app/ , *, ')
    ).toEqual(['http://localhost:3000', 'https://cinema.vercel.app']);
  });

  it('returns plain URL when SSL is disabled and SSL connection config when enabled', () => {
    const url = 'postgresql://user:pass@localhost:5432/cinema_core';
    expect(buildPgConnection(url, false)).toBe(url);
    expect(buildPgConnection(url, true)).toEqual({
      connectionString: url,
      ssl: { rejectUnauthorized: false },
    });
  });
});
