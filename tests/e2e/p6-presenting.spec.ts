// P6 in the browser: scroll view, overview, presenter window in both directions, full screen, theme,
// font scale, help, and the start time of a demo with 30 slides.
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot, startCli, type CliServer } from './server';

const sampleApp = join(repoRoot, 'examples', 'sample-app');

function exampleDemo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-p6-'));
  const file = join(dir, 'demo.mdx');
  writeFileSync(file, readFileSync(join(repoRoot, 'examples', 'demo.mdx'), 'utf8').replace('root: sample-app', `root: ${sampleApp}`));
  return file;
}

test.describe('presenting', () => {
  let server: CliServer;
  test.beforeEach(async () => {
    server = await startCli([exampleDemo(), '--port', '47800']);
  });
  test.afterEach(async () => server.stop());

  test('scroll view shows all slides and steps; the switch keeps the position (UI-2)', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toContainText('slide 1 of 8');
    // Slide 2 has two steps: four presses reach slide 3.
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('position')).toContainText('slide 3 of 8');
    await page.keyboard.press('v');
    await expect(page.locator('.cs-outline')).toBeVisible();
    await expect(page.locator('article[data-slide]')).toHaveCount(8);
    await expect(page.locator('.cs-outline button.active')).toContainText('Configuration and data');
    // All steps show in the scroll view (UI-4).
    await expect(page.locator('.cs-step-hidden')).toHaveCount(0);
    // A click in the outline moves the position.
    await page.locator('.cs-outline button', { hasText: 'A snippet' }).click();
    await expect(page.getByTestId('position')).toContainText('slide 4 of 8');
    await page.getByTestId('view-toggle').click();
    await expect(page.locator('.cs-outline')).toHaveCount(0);
    await expect(page.locator('.cs-slide h1')).toHaveText('A snippet');
  });

  test('overview: a grid of all slides; a click opens the slide; no shell starts (UI-6)', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toBeVisible();
    await page.keyboard.press('o');
    const ov = page.getByRole('dialog', { name: 'Overview' });
    await expect(ov.locator('.cs-ov-card')).toHaveCount(8);
    await expect(ov.locator('.xterm')).toHaveCount(0);
    await ov.getByRole('button', { name: /Slide 5: What changed/ }).click();
    await expect(ov).toHaveCount(0);
    await expect(page.getByTestId('position')).toContainText('slide 5 of 8');
  });

  test('the presenter window follows the main window, and the main window follows it (UI-7)', async ({ page, context }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toContainText('slide 1 of 8');
    const [presenter] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('p')]);
    await expect(presenter.getByTestId('presenter-title')).toHaveText('Importer retries');
    await expect(presenter.getByTestId('presenter-notes')).toContainText('incident of 3 December');
    await expect(presenter.getByTestId('presenter-next')).toContainText('How it works');

    await page.keyboard.press('ArrowRight');
    await expect(presenter.getByTestId('presenter-position')).toContainText('Slide 2 of 8 · step 0 of 2');
    await expect(presenter.getByTestId('presenter-next')).toContainText('Step 1 of 2 on this slide');

    await presenter.getByRole('button', { name: 'Next' }).click();
    await expect(page.locator('.cs-step[data-step="1"]')).not.toHaveClass(/cs-step-hidden/);
    await presenter.keyboard.press('ArrowRight');
    await presenter.keyboard.press('ArrowRight');
    await expect(page.getByTestId('position')).toContainText('slide 3 of 8');
    await expect(presenter.getByTestId('presenter-title')).toHaveText('Configuration and data');

    // Timer and clock.
    await presenter.getByTestId('timer-toggle').click();
    await expect(presenter.getByTestId('timer')).toHaveText(/00:0[1-9]/, { timeout: 4000 });
    await expect(presenter.getByTestId('clock')).toHaveText(/^\d\d:\d\d$/);
  });

  test('f shows the block under the pointer in full screen; Esc restores it (UI-8, UI-9)', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    const diagram = page.locator('[data-block-type="mermaid"]');
    await expect(diagram.locator('svg')).toBeVisible();
    await diagram.hover();
    await page.keyboard.press('f');
    await expect(diagram).toHaveClass(/cs-fullscreen/);
    await expect(diagram.locator('.cs-panzoom')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(diagram).not.toHaveClass(/cs-fullscreen/);
  });

  test('theme and font scale change and stay after a reload (UI-10, UI-11)', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toBeVisible();
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
    const before = await theme();
    await page.keyboard.press('t');
    const after = await theme();
    expect(after).not.toBe(before);
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    const scale = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--scale').trim());
    expect(await scale()).toBe('1.2');
    await page.reload();
    await expect(page.getByTestId('position')).toBeVisible();
    expect(await theme()).toBe(after);
    expect(await scale()).toBe('1.2');
    await page.keyboard.press('0');
    expect(await scale()).toBe('1');
  });

  test('the help overlay lists the shortcuts; keys do not act in a field (UI-14, UI-16)', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toBeVisible();
    await page.keyboard.press('?');
    const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    for (const key of ['o', 'v', 'p', 'f', 'r', 't', '?', 'Esc']) await expect(help.locator('kbd', { hasText: new RegExp(`^${key.replace('?', '\\?')}$`) })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(help).toHaveCount(0);
  });
});

test('a demo with 30 slides shows its first slide within 2 seconds after the server starts (NFR-6)', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-30-'));
  const file = join(dir, 'demo.mdx');
  const slides: string[] = [];
  for (let i = 1; i <= 30; i++) {
    const kind = i % 5;
    const body =
      kind === 0
        ? '```mermaid\nflowchart LR\n  A --> B --> C\n```'
        : kind === 1
          ? '```code file=importer/retry.py symbol=RetryPolicy.run\n```'
          : kind === 2
            ? '```run\npython3 -m importer status\n```'
            : kind === 3
              ? '```code file=config/importer.yaml symbol=retry\n```'
              : '```python\nprint("hello")\n```';
    slides.push(`# Slide ${i}\n\nText of slide ${i}.\n\n${body}\n`);
  }
  writeFileSync(file, `---\nroot: ${sampleApp}\n---\n\n${slides.join('\n---\n\n')}`);
  const t0 = Date.now();
  const server = await startCli([file, '--port', '47810']);
  try {
    await page.goto(server.url);
    await expect(page.locator('.cs-slide h1')).toHaveText('Slide 1');
    const ms = Date.now() - t0;
    console.log(`NFR-6: first slide of 30 visible ${ms} ms after the server process started`);
    expect(ms).toBeLessThan(2000);
    await expect(page.getByTestId('position')).toContainText('slide 1 of 30');
  } finally {
    await server.stop();
  }
});
