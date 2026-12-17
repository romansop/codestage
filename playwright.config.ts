import { defineConfig, devices } from '@playwright/test';

// Browser tests (A-19). Each test file starts its own Codestage server; see tests/e2e/server.ts.
// `npm run test:e2e` uses Chromium. `npm run test:e2e:all` adds Firefox and WebKit (the engine of Safari) (NFR-9);
// they need `npx playwright install firefox webkit` once.
const all = process.env.CODESTAGE_ALL_BROWSERS === '1';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ...(all
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        ]
      : []),
  ],
});
