// A temporary git repository: a copy of the sample app on main, and a branch "feature" with changes.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sampleApp = join(import.meta.dirname, '..', '..', 'examples', 'sample-app');

export function git(dir: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' },
  });
}

export function exampleRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-git-'));
  cpSync(sampleApp, dir, { recursive: true, filter: (src) => !src.includes('__pycache__') && !src.includes('.codestage') });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Sample app');
  git(dir, 'checkout', '-q', '-b', 'feature');
  // A change in Python: two lines above the method backoff, and a changed docstring.
  const retry = join(dir, 'importer', 'retry.py');
  const text = readFileSync(retry, 'utf8')
    .replace('    max_tries: int = 4\n', '    max_tries: int = 5\n    # The cap keeps the longest wait short.\n    cap: float = 8.0\n')
    .replace('"""Delay before the next attempt: base * 2 ** attempt."""', '"""Delay before the next attempt: base * 2 ** attempt, at most the cap."""');
  writeFileSync(retry, text);
  // A change in YAML, a new file, a deleted file, a renamed file.
  const yaml = join(dir, 'config', 'importer.yaml');
  writeFileSync(yaml, readFileSync(yaml, 'utf8').replace('max_tries: 4', 'max_tries: 5'));
  writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## 1.5.0\n\n- Retry with jitter.\n');
  rmSync(join(dir, 'importer', 'client.py'));
  renameSync(join(dir, 'data', 'sources.json'), join(dir, 'data', 'sources.v2.json'));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Retry with jitter');
  return dir;
}
