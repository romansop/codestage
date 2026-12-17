// P3 exit criteria in the browser: a failed run offers the recording with the "Recorded" label; Reset runs setup.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot, startCli, type CliServer } from './server';

function project(): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-rec-'));
  const file = join(dir, 'demo.mdx');
  writeFileSync(
    file,
    `---
root: .
setup:
  - echo good > state.txt
---

# Recordings

\`\`\`run id=check title="Depends on the state"
echo "state is $(cat state.txt)"; grep -q good state.txt
\`\`\`

\`\`\`run id=other
echo recorded output
\`\`\`
`,
  );
  return { dir, file };
}

let server: CliServer;
let p: { dir: string; file: string };

test.beforeEach(async () => {
  p = project();
  // Rehearse writes the recordings (REH-2).
  execFileSync('node', [join(repoRoot, 'dist', 'cli.js'), 'rehearse', p.file], { stdio: 'pipe' });
  // The demo breaks: the state is bad now.
  writeFileSync(join(p.dir, 'state.txt'), 'bad\n');
  server = await startCli([p.file, '--port', '47680']);
});
test.afterEach(async () => server.stop());

test('a failed run shows the banner, then the recording with the "Recorded" label (REH-5, REH-6)', async ({ page }) => {
  await page.goto(server.url);
  const b = page.locator('[data-block-id="check"]');
  await b.getByTestId('run').click();
  await expect(b.getByTestId('run-status')).toHaveAttribute('data-status', 'failed');
  await expect(b.locator('.cs-out-text')).toContainText('state is bad');
  const banner = b.getByTestId('recording-banner');
  await expect(banner).toContainText('This run failed. A recording of a good run from');
  await banner.getByTestId('show-recording').click();
  await expect(b.getByTestId('recorded-label')).toContainText(/Recorded.*not live · exit 0/);
  await expect(b.locator('.cs-out-text')).toContainText('state is good');
  await expect(b.getByTestId('recording-banner')).toHaveCount(0);
});

test('the presenter can show a recording before a run', async ({ page }) => {
  await page.goto(server.url);
  const b = page.locator('[data-block-id="other"]');
  await b.getByTestId('show-recording').click();
  await expect(b.getByTestId('recorded-label')).toBeVisible();
  await expect(b.locator('.cs-out-text')).toContainText('recorded output');
  // A live run replaces the recording.
  await b.getByTestId('run').click();
  await expect(b.getByTestId('run-status')).toHaveAttribute('data-status', 'passed');
  await expect(b.getByTestId('recorded-label')).toHaveCount(0);
});

test('Reset runs the setup commands again; then the run passes (REH-8)', async ({ page }) => {
  await page.goto(server.url);
  await page.getByTestId('setup-reset').click();
  await expect(page.getByTestId('setup-status')).toHaveText('Setup done');
  const b = page.locator('[data-block-id="check"]');
  await b.getByTestId('run').click();
  await expect(b.getByTestId('run-status')).toHaveAttribute('data-status', 'passed');
});
