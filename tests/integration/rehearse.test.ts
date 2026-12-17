// codestage rehearse (REH-7, REH-8, REH-9, CLI-5): exit codes for pass, fail, and time limit; setup; --only; pruning.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runRehearse } from '../../src/cli/rehearse';

let out = '';
beforeEach(() => {
  out = '';
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
    out += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
    out += String(chunk);
    return true;
  });
});
afterEach(() => vi.restoreAllMocks());

function project(front: string, body: string): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), 'cs-reh-'));
  const file = join(dir, 'demo.mdx');
  writeFileSync(file, `---\nroot: .\n${front}---\n\n# Rehearse\n\n${body}`);
  return { dir, file };
}

const run = (id: string, cmd: string, attrs = '') => `\`\`\`run id=${id}${attrs ? ' ' + attrs : ''}\n${cmd}\n\`\`\`\n\n`;

describe('rehearse', () => {
  it('passes, writes one recording per run block, and lists terminals as manual steps', async () => {
    const p = project('', run('one', 'echo one') + run('two', 'echo two >&2; exit 3', 'expect=3') + '```terminal id=t\n```\n');
    const code = await runRehearse(p.file, { json: true });
    const report = JSON.parse(out) as { ok: boolean; runs: { id: string; result: string; exitCode: number; recorded: boolean; slide: number }[]; manual: { id: string }[] };
    expect(code).toBe(0);
    expect(report.ok).toBe(true);
    expect(report.runs.map((r) => [r.id, r.result, r.exitCode, r.recorded, r.slide])).toEqual([
      ['one', 'pass', 0, true, 1],
      ['two', 'pass', 3, true, 1],
    ]);
    expect(report.manual).toEqual([{ id: 't', kind: 'terminal' }]);
    expect(readdirSync(join(p.dir, '.codestage', 'demo.mdx')).sort()).toEqual([expect.stringMatching(/^one-/), expect.stringMatching(/^two-/)]);
  });

  it('exit code 1 for a failed run and for a timed-out run; no recording for them', async () => {
    const p = project('', run('bad', 'exit 4') + run('late', 'sleep 5', 'timeout=1') + run('good', 'true'));
    const code = await runRehearse(p.file, {});
    expect(code).toBe(1);
    expect(out).toMatch(/bad\s+1\s+fail\s+4/);
    expect(out).toMatch(/late\s+1\s+timed out/);
    expect(out).toMatch(/good\s+1\s+pass\s+0/);
    expect(out).toContain('1 of 3 runs passed');
    expect(readdirSync(join(p.dir, '.codestage', 'demo.mdx'))).toEqual([expect.stringMatching(/^good-/)]);
  });

  it('stops at check errors before it runs anything', async () => {
    const p = project('', run('one', 'touch ran.txt') + '<Nope />\n');
    expect(await runRehearse(p.file, {})).toBe(1);
    expect(out).toContain('unknown-element');
    expect(existsSync(join(p.dir, 'ran.txt'))).toBe(false);
  });

  it('runs setup first; a failed setup command stops the rehearsal; --no-setup skips it (REH-8)', async () => {
    const ok = project('setup:\n  - echo ready > state.txt\n', run('use', 'grep -q ready state.txt'));
    expect(await runRehearse(ok.file, {})).toBe(0);

    const bad = project('setup:\n  - "false"\n  - touch second.txt\n', run('use', 'touch ran.txt'));
    expect(await runRehearse(bad.file, {})).toBe(1);
    expect(out).toContain('Setup failed');
    expect(existsSync(join(bad.dir, 'second.txt'))).toBe(false);
    expect(existsSync(join(bad.dir, 'ran.txt'))).toBe(false);

    expect(await runRehearse(bad.file, { setup: false })).toBe(0);
    expect(existsSync(join(bad.dir, 'ran.txt'))).toBe(true);
  });

  it('--only runs one block; an unknown ID is an error', async () => {
    const p = project('', run('a', 'touch a.txt') + run('b', 'touch b.txt'));
    expect(await runRehearse(p.file, { only: 'b' })).toBe(0);
    expect(existsSync(join(p.dir, 'a.txt'))).toBe(false);
    expect(existsSync(join(p.dir, 'b.txt'))).toBe(true);
    expect(await runRehearse(p.file, { only: 'zzz' })).toBe(1);
    expect(out).toContain('Run blocks: a, b');
  });

  it('deletes recordings of commands that changed (A-13)', async () => {
    const p = project('', run('a', 'echo 1'));
    await runRehearse(p.file, {});
    const first = readdirSync(join(p.dir, '.codestage', 'demo.mdx'));
    writeFileSync(p.file, `---\nroot: .\n---\n\n# Rehearse\n\n${run('a', 'echo 2')}`);
    await runRehearse(p.file, {});
    const second = readdirSync(join(p.dir, '.codestage', 'demo.mdx'));
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
    expect(out).toContain('Removed 1 unused recording');
  });
});
