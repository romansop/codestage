// P5 exit criteria in the browser: an interactive program in a terminal; the session survives slide
// changes; Restart; the message without node-pty; --locked.
import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot, startCli, type CliServer } from './server';

const sampleApp = join(repoRoot, 'examples', 'sample-app');

function demo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-term-'));
  const file = join(dir, 'demo.mdx');
  writeFileSync(
    file,
    `---\nroot: ${sampleApp}\n---\n\n# Shell\n\n\`\`\`terminal id=t shell=bash rows=12\npython3 -m importer ask\n\`\`\`\n\n---\n\n# Other\n\nText.\n`,
  );
  return file;
}

const screen = (page: Page) => page.locator('[data-block-id="t"] .xterm-rows');

test.describe('with node-pty', () => {
  let server: CliServer;
  test.beforeEach(async () => {
    server = await startCli([demo(), '--port', '47750']);
  });
  test.afterEach(async () => server.stop());

  test('runs an interactive Python program; keys go to the shell, not to the slides (EL-TERM-1, UI-14)', async ({ page }) => {
    await page.goto(server.url);
    const t = page.locator('[data-block-id="t"]');
    await expect(t.getByTestId('term-status')).toHaveAttribute('data-status', 'ready');
    // The prefill waits in the prompt (EL-TERM-2).
    await expect(screen(page)).toContainText('python3 -m importer ask');
    await t.locator('.xterm').click();
    await page.keyboard.press('Enter');
    await expect(screen(page)).toContainText('Your name:');
    await page.keyboard.type('Ada');
    await page.keyboard.press('Enter');
    await expect(screen(page)).toContainText('Hello, Ada!');
    // Space and arrows went to the shell: the slide did not change.
    await page.keyboard.type('echo one two');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('position')).toContainText('slide 1 of 2');
  });

  test('the session survives slide changes; Restart starts a new shell (EL-TERM-3)', async ({ page }) => {
    await page.goto(server.url);
    const t = page.locator('[data-block-id="t"]');
    await expect(t.getByTestId('term-status')).toHaveAttribute('data-status', 'ready');
    await t.locator('.xterm').click();
    await page.keyboard.press('Control+U');
    await page.keyboard.type('export MARK=kept-42');
    await page.keyboard.press('Enter');
    // Ctrl+Alt+→ navigates also from inside the terminal (UI-14).
    await page.keyboard.press('Control+Alt+ArrowRight');
    await expect(page.getByTestId('position')).toContainText('slide 2 of 2');
    await page.keyboard.press('Control+Alt+ArrowLeft');
    await expect(page.getByTestId('position')).toContainText('slide 1 of 2');
    await t.locator('.xterm').click();
    await page.keyboard.type('echo $MARK');
    await page.keyboard.press('Enter');
    await expect(screen(page)).toContainText('kept-42');

    await t.getByTestId('term-restart').click();
    await expect(t.getByTestId('term-status')).toHaveAttribute('data-status', 'ready');
    await t.locator('.xterm').click();
    await page.keyboard.press('Control+U');
    await page.keyboard.type('echo "[$MARK]"');
    await page.keyboard.press('Enter');
    await expect(screen(page)).toContainText('[]');
  });
});

test.describe('without node-pty', () => {
  let server: CliServer;
  test.beforeEach(async () => {
    server = await startCli([demo(), '--port', '47760'], { CODESTAGE_NO_PTY: '1' });
  });
  test.afterEach(async () => server.stop());

  test('the block shows the message and the body as a snippet (EL-TERM-5, NFR-10)', async ({ page }) => {
    await page.goto(server.url);
    const t = page.locator('[data-block-id="t"]');
    await expect(t.getByTestId('term-unavailable')).toContainText('Terminal is not available on this machine.');
    await expect(t.locator('.cs-code')).toContainText('python3 -m importer ask');
    await expect(t.locator('.xterm')).toHaveCount(0);
  });
});

test.describe('--locked', () => {
  let server: CliServer;
  test.beforeEach(async () => {
    server = await startCli([demo(), '--port', '47770', '--locked']);
  });
  test.afterEach(async () => server.stop());

  test('the terminal is off and has no controls (SEC-5)', async ({ page }) => {
    await page.goto(server.url);
    const t = page.locator('[data-block-id="t"]');
    await expect(t.getByTestId('term-unavailable')).toContainText('--locked');
    await expect(t.getByTestId('term-restart')).toHaveCount(0);
  });
});
