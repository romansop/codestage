// codestage init (CLI-7) and codestage skill (CLI-8).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInit, runSkill, skillFile } from '../../src/cli/init';
import { buildDocument } from '../../src/server/pipeline';

let out = '';
beforeEach(() => {
  out = '';
  const capture = (chunk: string | Uint8Array) => {
    out += String(chunk);
    return true;
  };
  vi.spyOn(process.stdout, 'write').mockImplementation(capture);
  vi.spyOn(process.stderr, 'write').mockImplementation(capture);
});
afterEach(() => vi.restoreAllMocks());

describe('init', () => {
  it('writes a template with the standard sections that passes check, and ignores recordings in git', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-init-'));
    const file = join(dir, 'talks', 'demo.mdx');
    expect(runInit(file)).toBe(0);
    const { doc } = await buildDocument(file, {});
    expect(doc.diagnostics).toEqual([]);
    expect(doc.slides.map((s) => s.title)).toEqual(['Sprint demo', 'What changed', 'How it works', 'Live demo', 'Next steps']);
    expect(readFileSync(join(dir, 'talks', '.gitignore'), 'utf8')).toContain('.codestage/');
  });

  it('does not overwrite a file, and adds .codestage/ to .gitignore only once', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-init-'));
    writeFileSync(join(dir, '.gitignore'), 'node_modules/');
    expect(runInit(join(dir, 'a.mdx'))).toBe(0);
    expect(runInit(join(dir, 'b.mdx'))).toBe(0);
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe('node_modules/\n# Codestage recordings\n.codestage/\n');
    writeFileSync(join(dir, 'a.mdx'), 'mine');
    expect(runInit(join(dir, 'a.mdx'))).toBe(1);
    expect(readFileSync(join(dir, 'a.mdx'), 'utf8')).toBe('mine');
    expect(out).toContain('does not overwrite');
  });
});

describe('skill', () => {
  it('prints the skill, and installs it into a folder', () => {
    expect(runSkill({})).toBe(0);
    expect(out).toContain('name: codestage');
    const dir = mkdtempSync(join(tmpdir(), 'cs-skill-'));
    expect(runSkill({ install: join(dir, 'skills', 'codestage') })).toBe(0);
    expect(readFileSync(join(dir, 'skills', 'codestage', 'SKILL.md'), 'utf8')).toBe(readFileSync(skillFile(), 'utf8'));
    expect(runSkill({ install: join(dir, 'skills', 'codestage') })).toBe(0);
    expect(out).toContain('Updated the Codestage skill');
  });
});
