import { defineConfig, devices } from '@playwright/test';

// Browser tests (A-19). Each test file starts its own Codestage server; see tests/e2e/server.ts.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
