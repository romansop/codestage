// Writes the version and the git commit of the build into dist/build-info.json (CLI-9, A-18).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

let commit;
let dirty = false;
try {
  commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .trim();
  dirty =
    execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim() !== '';
} catch {
  commit = null;
}
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('dist', { recursive: true });
writeFileSync(
  'dist/build-info.json',
  JSON.stringify({ version, commit: commit ? commit + (dirty ? '-dirty' : '') : null, builtAt: new Date().toISOString() }, null, 2) + '\n',
);
console.log(`build-info: ${version} ${commit ?? '(no git commit)'}${dirty ? ' (uncommitted changes)' : ''}`);
