// P4 exit criteria in the browser: a git diff in both views; file list and collapse; reload after a commit.
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exampleRepo, git } from '../helpers/gitrepo';
import { startCli, type CliServer } from './server';

let server: CliServer;
let repo: string;

test.beforeEach(async () => {
  repo = exampleRepo();
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-diff-'));
  const file = join(dir, 'demo.mdx');
  writeFileSync(file, `---\nroot: ${repo}\n---\n\n# What changed\n\n\`\`\`diff id=d range=main..HEAD\n\`\`\`\n`);
  server = await startCli([file, '--port', '47720']);
});
test.afterEach(async () => server.stop());

test('diff range=main..HEAD in the unified and the split view (EL-DIFF-3, EL-DIFF-4)', async ({ page }) => {
  await page.goto(server.url);
  const d = page.locator('[data-block-id="d"]');
  await expect(d.locator('.cs-diff-list-head')).toContainText('5 files changed');
  const py = d.locator('.cs-diff-file[data-path="importer/retry.py"]');
  await expect(py.locator('tr.cs-diff-add', { hasText: 'cap: float = 8.0' })).toBeVisible();
  await expect(py.locator('tr.cs-diff-del').first().locator('td').first()).toHaveText('21');
  await expect(py.locator('.cs-editor-link')).toHaveAttribute('href', /^vscode:\/\/file\/.*importer\/retry\.py:\d+$/);

  await d.getByRole('tab', { name: 'Split' }).click();
  await expect(d.locator('table.cs-diff-split').first()).toBeVisible();
  // Old and new line stand in one row.
  const row = py.locator('tr', { has: page.locator('td.cs-diff-del') }).first();
  await expect(row.locator('td.cs-diff-add')).toHaveCount(2);

  // Collapse a file.
  await py.getByRole('button', { name: 'Collapse the file' }).click();
  await expect(py.locator('table')).toHaveCount(0);
  await expect(d.locator('.cs-diff-file[data-path="importer/client.py"] .cs-diff-status')).toHaveText('deleted');
});

test('a new commit updates the diff without a manual reload (UI-12)', async ({ page }) => {
  await page.goto(server.url);
  const d = page.locator('[data-block-id="d"]');
  await expect(d.locator('.cs-diff-list-head')).toContainText('5 files changed');
  const readme = join(repo, 'README.md');
  writeFileSync(readme, readFileSync(readme, 'utf8') + '\nA new line.\n');
  git(repo, 'commit', '-q', '-am', 'Docs');
  await expect(d.locator('.cs-diff-list-head')).toContainText('6 files changed', { timeout: 10_000 });
});
