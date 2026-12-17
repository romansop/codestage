// The agent guide (AGT-5): complete, from the same sources as the skill, and in step with the CLI.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLI_REFERENCE, buildLlmsTxt } from '../../src/shared/llms';
import { ELEMENTS } from '../../src/shared/registry';
import { SHORTCUTS } from '../../src/shared/shortcuts';

const repo = join(import.meta.dirname, '..', '..');
const skill = readFileSync(join(repo, 'skill', 'SKILL.md'), 'utf8');
const example = readFileSync(join(repo, 'examples', 'demo.mdx'), 'utf8');
const guide = buildLlmsTxt({ skill, example, version: '9.9.9 (commit abc)' });

describe('agent guide', () => {
  it('follows the llms.txt layout: a title, a summary, sections', () => {
    expect(guide.startsWith('# Codestage\n\n> ')).toBe(true);
    expect(guide).toContain('Codestage 9.9.9 (commit abc).');
    // The YAML front matter of the skill is not in the guide.
    expect(guide).not.toMatch(/^name: codestage$/m);
    for (const h of [
      '## How to use this guide',
      '## Steps',
      '## Choosing elements',
      '## Format rules',
      '### Front matter',
      '## Element reference',
      '## Common mistakes',
      '## Template',
      '## Command line',
      '## Presenting',
      '## Output viewer',
      '## Limits and safety',
      '## Complete example',
    ])
      expect(guide, h).toContain(`\n${h}\n`);
  });

  it('has the reference of every element of the registry (AGT-2)', () => {
    for (const el of ELEMENTS) expect(guide, el.name).toMatch(new RegExp(`^### ${el.name}\\b`, 'm'));
  });

  it('has every key of the shortcut table, and the complete example demo', () => {
    for (const row of SHORTCUTS) for (const k of row.keys) expect(guide, k).toContain('`' + k + '`');
    expect(guide).toContain(example.trim());
  });

  it('lists every command and option of src/cli/main.ts, and no other', () => {
    const main = readFileSync(join(repo, 'src', 'cli', 'main.ts'), 'utf8');
    const inMain = new Set([...main.matchAll(/(?:\.option|new Option)\('(--[a-z-]+)/g)].map((m) => m[1]!));
    inMain.delete('--dev'); // hidden: development only
    const inGuide = new Set(CLI_REFERENCE.flatMap((c) => c.options.map(([f]) => f.split(' ')[0]!)));
    expect([...inGuide].sort()).toEqual([...inMain].sort());
    const commands = [...main.matchAll(/\.command\('([a-z]+)'/g)].map((m) => m[1]!).filter((c) => c !== 'present');
    for (const c of commands) expect(CLI_REFERENCE.some((r) => r.usage.startsWith(`codestage ${c}`)), c).toBe(true);
  });
});
