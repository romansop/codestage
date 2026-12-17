// P2 exit criteria in the browser: runs, stop, editable commands, --locked, views, large output.
import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot, startCli, type CliServer } from './server';

const sampleApp = join(repoRoot, 'examples', 'sample-app');

const DEMO = `---
title: Runs
root: ${sampleApp}
env:
  API_TOKEN: s3cr3t-token-value
---

# Runs

\`\`\`run id=both
python3 -m importer both --count 3 --delay 0.05
\`\`\`

\`\`\`run id=slow
python3 -m importer slow --lines 100 --delay 0.2
\`\`\`

\`\`\`run id=edit editable
python3 -m importer sync --dry-run
\`\`\`

---

# Views

\`\`\`run id=table
python3 -m importer sync --json
\`\`\`

\`\`\`run id=tree
python3 -m importer status --pretty
\`\`\`

\`\`\`run id=log
python3 -m importer logs --count 20
\`\`\`

\`\`\`run id=forced view=text
python3 -m importer sync --json
\`\`\`

---

# Edge cases

\`\`\`run id=fail expect=2
python3 -m importer fail --code 3
\`\`\`

\`\`\`run id=secret
python3 -m importer env API_TOKEN
\`\`\`

\`\`\`run id=big
python3 -m importer big --mb 6
\`\`\`

\`\`\`output id=yaml file=config/importer.yaml
\`\`\`
`;

function tempDemo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-e2e-'));
  const file = join(dir, 'runs.mdx');
  writeFileSync(file, DEMO);
  return file;
}

const block = (page: Page, id: string) => page.locator(`[data-block-id="${id}"]`);

async function run(page: Page, id: string, status: string): Promise<void> {
  const b = block(page, id);
  await b.getByTestId('run').click();
  await expect(b.getByTestId('run-status')).toHaveAttribute('data-status', status, { timeout: 20_000 });
}

test.describe('fixed and editable runs', () => {
  let server: CliServer;
  test.beforeEach(async () => {
    server = await startCli([tempDemo(), '--port', '47650']);
  });
  test.afterEach(async () => server.stop());

  test('a fixed run shows both streams in order, status, exit code, and duration (RUN-5, RUN-6)', async ({ page }) => {
    await page.goto(server.url);
    await run(page, 'both', 'passed');
    const lines = block(page, 'both').locator('.cs-out-line');
    await expect(lines).toHaveText(['out 0', 'err 0', 'out 1', 'err 1', 'out 2', 'err 2']);
    await expect(lines.nth(1)).toHaveClass(/cs-stderr/);
    await expect(block(page, 'both').getByTestId('run-status')).toContainText(/exit 0 · \d+(\.\d)? m?s/);
  });

  test('stop ends a run; output and state survive navigation (RUN-7, RUN-10)', async ({ page }) => {
    await page.goto(server.url);
    const b = block(page, 'slow');
    await b.getByTestId('run').click();
    await expect(b.locator('.cs-out-line').nth(2)).toBeVisible();
    await expect(b.getByTestId('run-status')).toContainText(/Running · \d/);
    await b.getByTestId('stop').click();
    await expect(b.getByTestId('run-status')).toHaveAttribute('data-status', 'stopped', { timeout: 5000 });
    const count = await b.locator('.cs-out-line').count();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await expect(b.getByTestId('run-status')).toHaveAttribute('data-status', 'stopped');
    await expect(b.locator('.cs-out-line')).toHaveCount(count);
  });

  test('an editable command runs with Ctrl+Enter; Reset restores it (EL-RUN-3)', async ({ page }) => {
    await page.goto(server.url);
    const b = block(page, 'edit');
    const input = b.getByLabel('Command');
    await input.fill('python3 -m importer sync --json');
    // Keys in the field do not navigate (UI-14).
    await input.press('ArrowRight');
    await expect(page.getByTestId('position')).toContainText('slide 1 of 3');
    await input.press('Control+Enter');
    await expect(b.getByTestId('run-status')).toHaveAttribute('data-status', 'passed', { timeout: 20_000 });
    await expect(b.locator('.cs-output')).toHaveAttribute('data-view', 'table');
    await b.getByRole('button', { name: 'Reset' }).click();
    await expect(input).toHaveValue('python3 -m importer sync --dry-run');
  });

  test('the r key runs the first block of the slide that has not run (section 10.1)', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toBeVisible();
    await page.keyboard.press('r');
    await expect(block(page, 'both').getByTestId('run-status')).toHaveAttribute('data-status', 'passed', { timeout: 20_000 });
    await expect(block(page, 'slow').getByTestId('run-status')).toHaveCount(0);
  });

  test('the server refuses a changed command for a fixed block (SEC-4)', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toBeVisible();
    const reply = await page.evaluate(
      (port) =>
        new Promise<string>((resolve) => {
          const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
          ws.onmessage = (e) => {
            const m = JSON.parse(e.data as string) as { type: string };
            if (m.type === 'hello') ws.send(JSON.stringify({ type: 'run.start', runId: 'x1', blockId: 'both', command: 'echo injected' }));
            else if (m.type !== 'doc.changed') resolve(e.data as string);
          };
        }),
      server.port,
    );
    expect(JSON.parse(reply)).toMatchObject({ type: 'error', code: 'refused' });
  });

  test('views: table, tree, log, a forced view, a switch, search, and copy (OUT-2 … OUT-9)', async ({ page, context, browserName }) => {
    // Only Chromium lets a test read the clipboard.
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toContainText('slide 1 of 3');
    await page.keyboard.press('ArrowRight');
    await run(page, 'table', 'passed');
    const table = block(page, 'table');
    await expect(table.locator('.cs-output')).toHaveAttribute('data-view', 'table');
    await expect(table.locator('th')).toHaveText(['source', 'rows', 'action', 'retries']);
    await table.locator('th', { hasText: 'rows' }).click();
    await expect(table.locator('tbody tr').first().locator('td').first()).toHaveText('archive');
    // Standard error is in its own section (OUT-7).
    await table.getByRole('button', { name: /Standard error/ }).click();
    await expect(table.locator('.cs-stderr-section')).toContainText('imported 9650 rows');
    await table.getByRole('tab', { name: 'Tree' }).click();
    await expect(table.locator('.cs-output')).toHaveAttribute('data-view', 'json');
    await table.getByRole('tab', { name: 'Text' }).click();
    await expect(table.locator('.cs-out-text')).toContainText('"source": "customers"');

    await run(page, 'tree', 'passed');
    const tree = block(page, 'tree');
    await expect(tree.locator('.cs-output')).toHaveAttribute('data-view', 'json');
    await expect(tree.locator('.cs-j-key', { hasText: 'version' })).toBeVisible();
    await expect(tree.locator('.cs-j-count').first()).toBeVisible();

    await run(page, 'log', 'passed');
    const log = block(page, 'log');
    await expect(log.locator('.cs-output')).toHaveAttribute('data-view', 'log');
    await expect(log.locator('.cs-log-row')).toHaveCount(20);
    await log.getByLabel('Minimum level').selectOption('warning');
    const warnings = await log.locator('.cs-log-row').count();
    expect(warnings).toBeGreaterThan(0);
    expect(warnings).toBeLessThan(20);
    await log.locator('.cs-log-main').first().click();
    await expect(log.locator('.cs-log-detail')).toContainText('"batch"');

    await run(page, 'forced', 'passed');
    await expect(block(page, 'forced').locator('.cs-output')).toHaveAttribute('data-view', 'text');

    await block(page, 'forced').getByLabel('Search the output').fill('orders');
    await expect(block(page, 'forced').locator('mark.cs-hit')).toHaveCount(1);
    await block(page, 'forced').getByTitle('Copy the full output').click();
    if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('"source": "orders"');
  });

  test('failure, masking, 5 MB of output, and a YAML output block', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.getByTestId('position')).toContainText('slide 1 of 3');
    await page.keyboard.press('End');
    await run(page, 'fail', 'failed');
    await expect(block(page, 'fail').getByTestId('run-status')).toContainText('exit 3 (expected 2)');

    await run(page, 'secret', 'passed');
    await expect(block(page, 'secret').locator('.cs-out-text')).toHaveText(/API_TOKEN=••••••/);
    await expect(block(page, 'secret')).not.toContainText('s3cr3t');

    await run(page, 'big', 'passed');
    const big = block(page, 'big');
    await expect(big.locator('.cs-out-line').first()).toBeVisible();
    await expect(big.locator('.cs-truncated')).toContainText('first 5 MB');
    // The page stays responsive: a search over 5 MB answers quickly (OUT-8).
    const t0 = Date.now();
    await big.getByLabel('Search the output').fill('line 0040000');
    await expect(big.locator('mark.cs-hit').first()).toBeVisible();
    expect(Date.now() - t0).toBeLessThan(5000);

    const yaml = block(page, 'yaml');
    await expect(yaml.locator('.cs-output')).toHaveAttribute('data-view', 'json');
    await expect(yaml.locator('.cs-j-key', { hasText: 'retry' })).toBeVisible();
  });
});

test.describe('--locked', () => {
  let server: CliServer;
  test.beforeEach(async () => {
    server = await startCli([tempDemo(), '--port', '47660', '--locked']);
  });
  test.afterEach(async () => server.stop());

  test('an editable block shows as fixed (SEC-5)', async ({ page }) => {
    await page.goto(server.url);
    const b = block(page, 'edit');
    await expect(b.getByTestId('run')).toBeVisible();
    await expect(b.getByLabel('Command')).toHaveCount(0);
    await expect(b.locator('.cs-run-fixed')).toContainText('sync --dry-run');
  });
});
