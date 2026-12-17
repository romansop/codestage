// P0 exit criteria: one process, one port, a page that shows "connected".
import { expect, test } from '@playwright/test';
import { startCli } from './server';

test('the built application connects over the WebSocket', async ({ page }) => {
  const server = await startCli(['examples/demo.mdx', '--port', '47600']);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname !== '127.0.0.1' && u.protocol !== 'data:') external.push(r.url());
  });
  try {
    await page.goto(server.url);
    // The token leaves the address bar after the exchange (A-17).
    await expect(page).toHaveURL(new RegExp(`^http://127\\.0\\.0\\.1:${server.port}/(#.*)?$`));
    await expect(page.locator('[data-state="connected"]').first()).toBeVisible();
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  } finally {
    await server.stop();
  }
});

test('development mode serves page, hot reload, and WebSocket on one port', async ({ page }) => {
  const server = await startCli(['examples/demo.mdx', '--port', '47620'], { CODESTAGE_DEV: '1' }, true);
  const errors: string[] = [];
  const logs: string[] = [];
  page.on('console', (m) => (m.type() === 'error' ? errors : logs).push(m.text()));
  try {
    await page.goto(server.url);
    await expect(page.locator('[data-state="connected"]').first()).toBeVisible();
    // The Vite client logs "[vite] connected." when its hot reload socket works on the same port.
    await expect.poll(() => logs.some((l) => l.includes('[vite] connected')), { timeout: 10_000 }).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await server.stop();
  }
});
