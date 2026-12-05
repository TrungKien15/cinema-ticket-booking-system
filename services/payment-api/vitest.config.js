import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Both integration suites migrate the same PostgreSQL test database.
    fileParallelism: false,
  },
});
