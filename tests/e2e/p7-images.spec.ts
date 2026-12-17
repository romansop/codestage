// Images in the browser (EL-IMG-4): a framed block with full screen, and an inline picture.
import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startCli } from './server';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="40" height="40"><rect width="10" height="10" fill="red"/></svg>';

test('a block image has a frame and full screen; an inline image is as high as the text (EL-IMG-4)', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-img-'));
  mkdirSync(join(dir, '.git'));
  mkdirSync(join(dir, 'shots'));
  writeFileSync(join(dir, 'shots', 'dot.png'), PNG);
  writeFileSync(join(dir, 'shots', 'icon.svg'), SVG);
  writeFileSync(join(dir, 'demo.mdx'), '# Pictures\n\n![A dot](shots/dot.png "The report")\n\nPress ![the icon](shots/icon.svg) to start.\n');
  const server = await startCli([join(dir, 'demo.mdx'), '--port', '47840']);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  try {
    await page.goto(server.url);
    const frame = page.locator('[data-block-type="image"]');
    await expect(frame.locator('.cs-frame-title')).toHaveText('The report');
    const img = frame.locator('img.cs-image');
    await expect(img).toHaveAttribute('alt', 'A dot');
    expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1);

    const inline = page.locator('p img.cs-image-inline');
    await expect(inline).toHaveAttribute('alt', 'the icon');
    const h = await inline.evaluate((i) => i.getBoundingClientRect().height);
    const font = await inline.evaluate((i) => parseFloat(getComputedStyle(i.parentElement!).fontSize));
    expect(h).toBeGreaterThan(font * 0.9);
    expect(h).toBeLessThan(font * 1.5);

    await frame.hover();
    await page.keyboard.press('f');
    await expect(frame).toHaveClass(/cs-fullscreen/);
    await expect(frame.locator('.cs-panzoom img.cs-image')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(frame).not.toHaveClass(/cs-fullscreen/);

    // The pictures came inside the document: no request for a picture file (D-3).
    expect(requests.filter((u) => /\.(png|svg)(\?|$)/.test(u))).toEqual([]);
  } finally {
    await server.stop();
  }
});
