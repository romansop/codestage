// NFR-8: in present mode the page makes no request to another machine.
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot, startCli } from './server';

test('the page loads everything from the local server, on every slide and view (NFR-8)', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-offline-'));
  const file = join(dir, 'demo.mdx');
  writeFileSync(file, readFileSync(join(repoRoot, 'examples', 'demo.mdx'), 'utf8').replace('root: sample-app', `root: ${join(repoRoot, 'examples', 'sample-app')}`));
  const server = await startCli([file, '--port', '47830']);
  const foreign: string[] = [];
  const isLocal = (url: string) => /^(data:|blob:|about:)/.test(url) || new URL(url).hostname === '127.0.0.1';
  page.on('request', (r) => {
    if (!isLocal(r.url())) foreign.push(r.url());
  });
  page.on('websocket', (ws) => {
    if (!isLocal(ws.url().replace(/^ws/, 'http'))) foreign.push(ws.url());
  });
  try {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toContainText('slide 1 of 8');
    // Every slide, every step, a run, the overview, the scroll view, the help.
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('position')).toContainText('slide 8 of 8');
    await page.goto(`http://127.0.0.1:${server.port}/#/6`);
    await page.locator('[data-block-id="sync"]').getByTestId('run').click();
    await expect(page.locator('[data-block-id="sync"] .cs-output')).toHaveAttribute('data-view', 'table');
    await page.keyboard.press('o');
    await page.keyboard.press('Escape');
    await page.keyboard.press('v');
    await expect(page.locator('.cs-outline')).toBeVisible();
    await page.keyboard.press('?');
    await page.waitForTimeout(500);
    expect(foreign).toEqual([]);
  } finally {
    await server.stop();
  }
});
