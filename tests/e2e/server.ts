// Starts the Codestage CLI as a child process for browser tests.
import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';

export const repoRoot = join(import.meta.dirname, '..', '..');

export interface CliServer {
  url: string;
  port: number;
  output: () => string;
  stop: () => Promise<void>;
}

export async function startCli(args: string[], env: Record<string, string> = {}, useTsx = false): Promise<CliServer> {
  const cmd = useTsx ? join(repoRoot, 'node_modules', '.bin', 'tsx') : 'node';
  const entry = useTsx ? join(repoRoot, 'src', 'cli', 'main.ts') : join(repoRoot, 'dist', 'cli.js');
  const child: ChildProcess = spawn(cmd, [entry, ...args, '--no-open'], {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    detached: true,
  });
  let text = '';
  child.stdout?.on('data', (d: Buffer) => (text += d.toString()));
  child.stderr?.on('data', (d: Buffer) => (text += d.toString()));
  const url = await new Promise<string>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Codestage did not print a URL:\n' + text)), 30_000);
    const check = () => {
      const m = /http:\/\/127\.0\.0\.1:\d+\/\?t=[0-9a-f]{32}/.exec(text);
      if (m) {
        clearTimeout(t);
        resolve(m[0]);
      } else setTimeout(check, 50);
    };
    check();
  });
  return {
    url,
    port: Number(new URL(url).port),
    output: () => text,
    stop: async () => {
      if (child.exitCode !== null) return;
      const done = new Promise((r) => child.once('exit', r));
      try {
        process.kill(-child.pid!, 'SIGTERM');
      } catch {
        // already gone
      }
      await Promise.race([done, new Promise((r) => setTimeout(r, 5000))]);
    },
  };
}
