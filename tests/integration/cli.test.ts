// CLI tests (CLI-1, CLI-9). They run the built CLI as a child process; run "npm run build" first.
import { describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const cli = join(root, 'dist', 'cli.js');
const built = existsSync(cli);

function run(args: string[]): { code: number; out: string; err: string } {
  try {
    const out = execFileSync('node', [cli, ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out, err: '' };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: err.stdout, err: err.stderr };
  }
}

describe.skipIf(!built)('built CLI', () => {
  it('--version prints the version and the git commit', () => {
    const r = run(['--version']);
    expect(r.code).toBe(0);
    const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    expect(r.out).toMatch(/^codestage \d+\.\d+\.\d+ \(commit [0-9a-f]{12}(-dirty)?\)/);
    expect(r.out).toContain(commit);
  });

  it('--help lists all commands', () => {
    const r = run(['--help']);
    for (const c of ['present', 'check', 'rehearse', 'elements', 'init', 'skill']) expect(r.out).toContain(c);
  });

  it('each command has --help', () => {
    for (const c of ['present', 'check', 'rehearse', 'elements', 'init', 'skill']) {
      expect(run([c, '--help']).code).toBe(0);
    }
  });

  it('a missing demo file gives exit code 1', () => {
    const r = run(['no-such-file.mdx', '--no-open']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('file not found');
  });

  it('"codestage <file>" starts present mode on one port and prints the URL', async () => {
    const child = spawn('node', [cli, 'examples/demo.mdx', '--no-open', '--port', '47480'], { cwd: root });
    const out = await new Promise<string>((resolve, reject) => {
      let text = '';
      const t = setTimeout(() => reject(new Error('no URL printed: ' + text)), 15000);
      child.stdout.on('data', (d: Buffer) => {
        text += d.toString();
        if (/\?t=[0-9a-f]{32}/.test(text)) {
          clearTimeout(t);
          resolve(text);
        }
      });
    });
    child.kill('SIGTERM');
    expect(out).toMatch(/http:\/\/127\.0\.0\.1:\d+\/\?t=/);
  });
});
