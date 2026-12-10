import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The integration suites migrate the same PostgreSQL test database.
    fileParallelism: false,
  },
});
