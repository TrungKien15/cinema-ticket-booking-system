import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['knexfile.js', 'src/index.js', 'src/config/db.js', 'tests/**'],
      thresholds: {
        lines: 60,
        statements: 60,
      },
    },
  },
});
