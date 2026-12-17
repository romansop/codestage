// P1 exit criteria in the browser: rendering, navigation, steps, live reload, error overlay.
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot, startCli, type CliServer } from './server';

const sampleApp = join(repoRoot, 'examples', 'sample-app');

function tempDemo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-'));
  // The static slides of P1 only: the later slides start with '# What changed'.
  const full = readFileSync(join(repoRoot, 'examples', 'demo.mdx'), 'utf8').replace('root: sample-app', `root: ${sampleApp}`);
  const text = full.slice(0, full.indexOf('\n---\n\n# What changed')) + '\n';
  const file = join(dir, 'demo.mdx');
  writeFileSync(file, text);
  return file;
}

let server: CliServer;
let demo: string;

test.beforeEach(async () => {
  demo = tempDemo();
  server = await startCli([demo, '--port', '47640']);
});

test.afterEach(async () => {
  await server.stop();
});

test('renders the example with code, diagram, columns, tabs, callouts, and steps', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await expect(page.getByTestId('position')).toContainText('slide 1 of 4');
  await expect(page.locator('kbd').first()).toHaveText('→');
  await expect(page.locator('.cs-slide')).toContainText('{"ok": true}');

  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#\/2$/);
  await expect(page.locator('[data-block-type="code"] .cs-line[data-line="27"]')).toHaveClass(/cs-em/);
  await expect(page.locator('.cs-mermaid svg')).toBeVisible();
  await expect(page.locator('.cs-columns > .cs-col')).toHaveCount(2);

  // Steps: hidden until "next" (UI-4).
  const step1 = page.locator('.cs-step[data-step="1"]');
  await expect(step1).toHaveClass(/cs-step-hidden/);
  await page.keyboard.press('Space');
  await expect(step1).not.toHaveClass(/cs-step-hidden/);
  await expect(page).toHaveURL(/#\/2\/1$/);
  await page.keyboard.press('PageDown');
  await expect(page.locator('.cs-step[data-step="2"]')).not.toHaveClass(/cs-step-hidden/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.cs-step[data-step="2"]')).toHaveClass(/cs-step-hidden/);

  // Ref chip opens the code overlay (EL-REF-2).
  await page.keyboard.press('ArrowRight');
  await page.locator('button.cs-ref').click();
  await expect(page.getByRole('dialog')).toContainText('importer/client.py');
  await expect(page.getByRole('dialog').getByText('Open in editor')).toHaveAttribute('href', /^vscode:\/\/file\/.*client\.py:14$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Tabs (EL-TABS-1).
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('position')).toContainText('slide 3 of 4');
  await expect(page.locator('.cs-tabpanel:visible')).toContainText('retry:');
  await page.getByRole('tab', { name: 'README' }).click();
  await expect(page.locator('.cs-tabpanel:visible')).toContainText('## Usage');

  await page.keyboard.press('End');
  await expect(page.getByTestId('position')).toContainText('slide 4 of 4');
  await page.keyboard.press('Home');
  await expect(page.getByTestId('position')).toContainText('slide 1 of 4');
  expect(errors).toEqual([]);
});

test('a copied URL opens the same slide and step (UI-5)', async ({ page }) => {
  await page.goto(server.url);
  await expect(page.getByTestId('position')).toBeVisible();
  await page.goto(`http://127.0.0.1:${server.port}/#/2/1`);
  await expect(page.getByTestId('position')).toContainText('slide 2 of 4');
  await expect(page.locator('.cs-step[data-step="1"]')).not.toHaveClass(/cs-step-hidden/);
  await expect(page.locator('.cs-step[data-step="2"]')).toHaveClass(/cs-step-hidden/);
});

test('live reload keeps the position; a syntax error shows the overlay over the last valid version', async ({ page }) => {
  await page.goto(server.url);
  await expect(page.getByTestId('position')).toContainText('slide 1 of 4');
  await page.keyboard.press('End');
  await expect(page.getByTestId('position')).toContainText('slide 4 of 4');

  const original = readFileSync(demo, 'utf8');
  writeFileSync(demo, original.replace('# A snippet', '# A changed snippet'));
  await expect(page.locator('.cs-slide h1')).toHaveText('A changed snippet');
  await expect(page.getByTestId('position')).toContainText('slide 4 of 4');

  // A fatal error: the overlay shows the line; the slides of the last valid version stay (UI-13).
  writeFileSync(demo, original.replace('# A snippet', '# A snippet with List<int>'));
  const dialog = page.getByRole('dialog', { name: 'Problems in the demo file' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Syntax error');
  await expect(dialog).toContainText('inline code');
  await expect(page.locator('.cs-slide h1')).toHaveText('A changed snippet');

  writeFileSync(demo, original);
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.cs-slide h1')).toHaveText('A snippet');
});

test('a referenced file change updates the code block (UI-12)', async ({ page }) => {
  const tmp = mkdtempSync(join(tmpdir(), 'cs-e2e-ref-'));
  writeFileSync(join(tmp, 'mod.py'), 'def f():\n    return 1\n');
  const file = join(tmp, 'd.mdx');
  writeFileSync(file, `---\nroot: .\n---\n\n# Ref\n\n\`\`\`code file=mod.py symbol=f\n\`\`\`\n`);
  const s2 = await startCli([file, '--port', '47660']);
  try {
    await page.goto(s2.url);
    await expect(page.locator('.cs-code')).toContainText('return 1');
    writeFileSync(join(tmp, 'mod.py'), '# moved\n\ndef f():\n    return 2\n');
    await expect(page.locator('.cs-code')).toContainText('return 2');
    await expect(page.locator('.cs-line').first()).toHaveAttribute('data-line', '3');
  } finally {
    await s2.stop();
  }
});
