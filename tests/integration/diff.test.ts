// diff resolver (EL-DIFF-1, EL-DIFF-2, EL-DIFF-4, A-17) against a temporary git repository.
import { beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CodeBlock, DiffBlock, ErrorBlock } from '../../src/shared/model';
import { buildDocument } from '../../src/server/pipeline';
import { exampleRepo } from '../helpers/gitrepo';

let repo: string;
beforeAll(() => {
  repo = exampleRepo();
});

async function build(body: string, root = repo) {
  const dir = mkdtempSync(join(tmpdir(), 'cs-diffdemo-'));
  const file = join(dir, 'demo.mdx');
  writeFileSync(file, `---\nroot: ${root}\n---\n\n# Diff\n\n${body}`);
  return buildDocument(file, {});
}

const text = (tokens: { c: string }[]) => tokens.map((t) => t.c).join('');

describe('diff from git', () => {
  it('reads main..feature with statuses, counts, line numbers, and highlighting', async () => {
    const r = await build('```diff id=d range=main..feature\n```\n');
    expect(r.doc.diagnostics).toEqual([]);
    const b = r.doc.blocks.d as DiffBlock;
    expect(b.type).toBe('diff');
    const byPath = Object.fromEntries(b.files.map((f) => [f.path, f]));
    expect(Object.keys(byPath).sort()).toEqual(['CHANGELOG.md', 'config/importer.yaml', 'data/sources.v2.json', 'importer/client.py', 'importer/retry.py']);
    expect(byPath['CHANGELOG.md']!.status).toBe('added');
    expect(byPath['importer/client.py']!.status).toBe('deleted');
    expect(byPath['importer/client.py']!.editorUrl).toBeUndefined();
    expect(byPath['data/sources.v2.json']).toMatchObject({ status: 'renamed', oldPath: 'data/sources.json' });
    const py = byPath['importer/retry.py']!;
    expect(py).toMatchObject({ status: 'modified', additions: 4, deletions: 2 });
    expect(py.editorUrl).toMatch(/^vscode:\/\/file\/.*importer\/retry\.py:\d+$/);
    const added = py.hunks.flatMap((h) => h.lines).filter((l) => l.kind === 'add');
    expect(added.map((l) => text(l.tokens))).toContain('    cap: float = 8.0');
    const del = py.hunks.flatMap((h) => h.lines).find((l) => l.kind === 'del')!;
    expect(del.oldNo).toBe(21);
    expect(del.newNo).toBeUndefined();
    // Python is highlighted: a keyword has a colour for both themes.
    const tok = added.flatMap((l) => l.tokens).find((t) => t.c.includes('float'));
    expect(tok?.l && tok.d).toBeTruthy();
  });

  it('limits the diff to the files of the file attribute; a deleted file is allowed', async () => {
    const r = await build('```diff id=d range=main..feature file="config/importer.yaml, importer/client.py"\n```\n');
    expect((r.doc.blocks.d as DiffBlock).files.map((f) => f.path).sort()).toEqual(['config/importer.yaml', 'importer/client.py']);
  });

  it('a code block finds the method after lines were added above it (P4 exit criterion)', async () => {
    const r = await build('```code id=c file=importer/retry.py symbol=RetryPolicy.backoff\n```\n');
    const c = r.doc.blocks.c as CodeBlock;
    expect(c.startLine).toBe(27);
    expect(text(c.lines[0]!.tokens)).toContain('@staticmethod');
  });

  it('watches HEAD and the reference log of HEAD', async () => {
    const r = await build('```diff id=d range=main..feature\n```\n');
    expect([...r.watch].some((p) => p.endsWith(join('.git', 'HEAD')))).toBe(true);
    expect([...r.watch].some((p) => p.endsWith(join('.git', 'logs', 'HEAD')))).toBe(true);
  });

  it('errors: invalid range, no changes, not a repository, a path outside the root', async () => {
    const bad = await build('```diff id=d range=main..nope\n```\n');
    expect((bad.doc.blocks.d as ErrorBlock).type).toBe('error');
    expect(bad.doc.diagnostics[0]).toMatchObject({ rule: 'diff-git', severity: 'error' });
    expect(bad.doc.diagnostics[0]!.message).toContain('main..nope');

    const none = await build('```diff id=d range=main..main\n```\n');
    expect(none.doc.diagnostics[0]!.message).toContain('has no changes');

    const plain = mkdtempSync(join(tmpdir(), 'cs-nogit-'));
    const notRepo = await build('```diff id=d range=HEAD~1\n```\n', plain);
    expect(notRepo.doc.diagnostics[0]!.message).toContain('not in a git repository');

    const outside = await build('```diff id=d range=main..feature file=../x\n```\n');
    expect(outside.doc.diagnostics[0]).toMatchObject({ rule: 'file' });
  });

  it('refuses a range that starts with "-" before git runs (A-17)', async () => {
    const r = await build('```diff id=d range="--output=/tmp/x"\n```\n');
    expect(r.doc.diagnostics.map((d) => d.rule)).toContain('attributes');
  });
});

describe('literal diff', () => {
  it('shows a unified diff from the body (EL-DIFF-2)', async () => {
    const body = ['--- a/app.py', '+++ b/app.py', '@@ -1,2 +1,2 @@', ' import os', '-x = 1', '+x = 2', ''].join('\n');
    const r = await build('```diff id=d\n' + body + '```\n');
    const b = r.doc.blocks.d as DiffBlock;
    expect(b.files[0]).toMatchObject({ path: 'app.py', additions: 1, deletions: 1 });
    expect(b.files[0]!.editorUrl).toBeUndefined();
  });

  it('a body that is not a diff is an error with a hint', async () => {
    const r = await build('```diff id=d\nnot a diff\n```\n');
    expect(r.doc.diagnostics[0]).toMatchObject({ rule: 'diff-body' });
    expect(r.doc.diagnostics[0]!.hint).toContain('git diff');
  });
});
