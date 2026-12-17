import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

let cachedRoot: string | null = null;

/** The folder of the Codestage installation (the folder with its package.json). */
export function packageRoot(): string {
  if (cachedRoot) return cachedRoot;
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const pkg = join(dir, 'package.json');
    if (existsSync(pkg)) {
      try {
        if (JSON.parse(readFileSync(pkg, 'utf8')).name === 'codestage') {
          cachedRoot = dir;
          return dir;
        }
      } catch {
        // keep looking
      }
    }
    const parent = dirname(dir);
    if (parent === dir) throw new Error('Cannot find the Codestage installation folder');
    dir = parent;
  }
}

export function clientDir(): string {
  return join(packageRoot(), 'dist', 'client');
}

export interface VersionInfo {
  version: string;
  commit: string | null;
}

let cachedVersion: VersionInfo | null = null;

/** Version of package.json and the git commit of the installation (CLI-9, A-18). */
export function versionInfo(): VersionInfo {
  if (cachedVersion) return cachedVersion;
  const root = packageRoot();
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version as string;
  let commit: string | null = null;
  const info = join(root, 'dist', 'build-info.json');
  if (existsSync(info)) {
    try {
      commit = JSON.parse(readFileSync(info, 'utf8')).commit ?? null;
    } catch {
      commit = null;
    }
  }
  if (!commit) {
    try {
      commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
    } catch {
      commit = null;
    }
  }
  cachedVersion = { version, commit };
  return cachedVersion;
}
