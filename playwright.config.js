import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests for the five main flows in the course spec (§2.2).
 * They run against a live stack: by default the Docker Compose one (`docker compose up -d`),
 * where the web app is served on port 3000. Override the URLs to target `npm run dev` instead.
 */
export default defineConfig({
  testDir: './e2e',
  // The flows share one database (seats, showtimes), so they run one at a time.
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    actionTimeout: 15_000,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Video needs Playwright's ffmpeg build (`npx playwright install ffmpeg`), so it is opt-in.
    video: process.env.E2E_VIDEO ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'chromium',
      // E2E_BROWSER_CHANNEL=chrome reuses an installed Google Chrome instead of `npx playwright install chromium`.
      use: { ...devices['Desktop Chrome'], channel: process.env.E2E_BROWSER_CHANNEL || undefined },
    },
  ],
});
