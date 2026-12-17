// Runner against the sample app (A-10, A-19): streams, stop, time limit, size limit, environment.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { Masker } from '../../src/server/runner/masker';
import { buildEnv } from '../../src/server/runner/env';
import { startRun, type RunOptions } from '../../src/server/runner/runner';
import { DEFAULT_FRONT_MATTER } from '../../src/server/pipeline/frontmatter';

const app = join(import.meta.dirname, '..', '..', 'examples', 'sample-app');

function opts(command: string, extra: Partial<RunOptions> = {}): RunOptions {
  return {
    command,
    cwd: app,
    shell: 'bash',
    env: buildEnv({ fm: { ...DEFAULT_FRONT_MATTER }, root: app, envFileVars: {} }),
    timeoutSec: 30,
    masker: new Masker(),
    ...extra,
  };
}

function collect(o: RunOptions) {
  const out: { stream: string; data: string; t: number }[] = [];
  const run = startRun(o, { onOutput: (stream, data, _seq, t) => out.push({ stream, data, t }) });
  return { run, out, text: (s: string) => out.filter((c) => c.stream === s).map((c) => c.data).join('') };
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe('runner', () => {
  it('captures standard output and standard error separately, in order of arrival', async () => {
    const c = collect(opts('python3 -m importer both --count 3 --delay 0.05'));
    const r = await c.run.done;
    expect(r.exitCode).toBe(0);
    expect(c.text('stdout')).toBe('out 0\nout 1\nout 2\n');
    expect(c.text('stderr')).toBe('err 0\nerr 1\nerr 2\n');
    expect(c.out.map((x) => x.data.trim())).toEqual(['out 0', 'err 0', 'out 1', 'err 1', 'out 2', 'err 2']);
  });

  it('streams output while the command runs (RUN-4)', async () => {
    const c = collect(opts('python3 -m importer slow --lines 3 --delay 0.3'));
    await c.run.done;
    expect(c.out).toHaveLength(3);
    expect(c.out[2]!.t - c.out[0]!.t).toBeGreaterThan(450);
  });

  it('reports the exit code of a failing command', async () => {
    const c = collect(opts('python3 -m importer fail --code 3'));
    const r = await c.run.done;
    expect(r.exitCode).toBe(3);
    expect(c.text('stderr')).toContain('exit code 3');
  });

  it('stop ends the command and its child processes (RUN-7)', async () => {
    const c = collect(opts('python3 -m importer children'));
    while (!c.text('stdout').includes('child')) await new Promise((r) => setTimeout(r, 30));
    const [, parent, child] = /parent (\d+) child (\d+)/.exec(c.text('stdout'))!.map(Number) as [number, number, number];
    const t0 = Date.now();
    c.run.stop();
    const r = await c.run.done;
    expect(Date.now() - t0).toBeLessThan(3500);
    expect(r.stopped).toBe(true);
    await new Promise((res) => setTimeout(res, 200));
    expect(alive(parent)).toBe(false);
    expect(alive(child)).toBe(false);
  });

  it('kills a process that ignores SIGTERM after 3 seconds', async () => {
    const c = collect(opts('python3 -m importer ignore-term'));
    while (!c.text('stdout').includes('ignoring')) await new Promise((r) => setTimeout(r, 30));
    const t0 = Date.now();
    c.run.stop();
    const r = await c.run.done;
    const elapsed = Date.now() - t0;
    expect(elapsed).toBeGreaterThan(2500);
    expect(elapsed).toBeLessThan(5000);
    expect(r.signal).toBe('SIGKILL');
  });

  it('stops a command at its time limit (RUN-8)', async () => {
    const c = collect(opts('sleep 30', { timeoutSec: 1 }));
    const r = await c.run.done;
    expect(r.timedOut).toBe(true);
    expect(r.durationMs).toBeLessThan(2500);
  });

  it('keeps at most the size limit and lets the process finish (RUN-9)', async () => {
    const c = collect(opts('python3 -m importer big --mb 2', { maxBytes: 1024 * 1024 }));
    const r = await c.run.done;
    expect(r.truncated).toBe(true);
    expect(r.exitCode).toBe(0);
    expect(Buffer.byteLength(c.text('stdout'))).toBe(1024 * 1024);
  });

  it('builds the environment in order: process, defaults, envFile, env, venv (RUN-2, RUN-3)', async () => {
    const fm = { ...DEFAULT_FRONT_MATTER, env: { B: 'from-env', C: 'from-env' }, venv: '.venv' };
    const env = buildEnv({ fm, root: app, envFileVars: { A: 'from-file', B: 'from-file' }, base: { A: 'process', PATH: '/usr/bin:/bin', PYTHONUNBUFFERED: '0' } });
    expect(env.A).toBe('from-file');
    expect(env.B).toBe('from-env');
    expect(env.C).toBe('from-env');
    expect(env.PYTHONUNBUFFERED).toBe('1');
    expect(env.FORCE_COLOR).toBe('1');
    expect(env.VIRTUAL_ENV).toBe(join(app, '.venv'));
    expect(env.PATH).toBe(`${join(app, '.venv', 'bin')}:/usr/bin:/bin`);
  });

  it('a command that cannot start reports an error', async () => {
    const r = await startRun(opts('true', { shell: '/no/such/shell' })).done;
    expect(r.error).toBeTruthy();
  });

  it('masks a secret value before the listener sees it', async () => {
    const c = collect(opts('python3 -m importer env API_TOKEN', { masker: new Masker(['s3cr3t-value']), env: { ...process.env, API_TOKEN: 's3cr3t-value' } }));
    await c.run.done;
    expect(c.text('stdout')).toBe('API_TOKEN=••••••\n');
  });
});

describe('sample app', () => {
  it('runs with the python3 of this machine', () => {
    expect(execFileSync('python3', ['-m', 'importer', '--version'], { cwd: app, encoding: 'utf8' })).toContain('importer');
  });
});
