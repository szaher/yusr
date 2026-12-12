import { defineConfig, devices } from "@playwright/test";

import { TEST_DATABASE_URL, E2E_BASE_URL, E2E_PORT } from "./e2e/test-env";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",

  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",

  use: {
    baseURL: E2E_BASE_URL,
    locale: "ar",
    trace: "on-first-retry",
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "e2e/.auth/admin.json",
      },
    },
  ],

  webServer: {
    command: `pnpm exec next dev --turbopack --port ${E2E_PORT}`,
    // Health endpoint: the landing page needs seeded tables, which global
    // setup creates only after the server is up.
    url: `${E2E_BASE_URL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      // Every spec logs in from 127.0.0.1; the production default (5/min)
      // would throttle the suite. Covered by server/lib/__tests__/rate-limit.test.ts.
      LOGIN_RATE_LIMIT_PER_MINUTE: "1000",
    },
  },
});
