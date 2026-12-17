// Element registry (A-5, D-5, AGT-2): one source for validation, the reference, the skill, and the renderer.
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ELEMENTS, checkAttributes, getElement, referenceJson, skillWithReference } from '../../src/shared/registry';
import { buildDocument } from '../../src/server/pipeline';

const repo = join(import.meta.dirname, '..', '..');

describe('registry', () => {
  it('has the elements of the specification', () => {
    expect(ELEMENTS.map((e) => e.name).sort()).toEqual(
      ['Callout', 'Col', 'Columns', 'Notes', 'Ref', 'Step', 'Tab', 'Tabs', 'code', 'diff', 'image', 'mermaid', 'output', 'run', 'snippet', 'table', 'terminal'].sort(),
    );
  });

  it('each element has a summary, an example, and requirement IDs', () => {
    for (const el of ELEMENTS) {
      expect(el.summary.length, el.name).toBeGreaterThan(10);
      expect(el.example.length, el.name).toBeGreaterThan(5);
      expect(el.spec.length, el.name).toBeGreaterThan(0);
      for (const [name, a] of Object.entries(el.attributes)) expect(a.description.length, `${el.name}.${name}`).toBeGreaterThan(3);
    }
  });

  it('checks flags, numbers, enums, and line sets', () => {
    const run = getElement('run')!;
    expect(checkAttributes(run, { editable: true, timeout: '30', expect: '2', view: 'json' })).toEqual({
      ok: true,
      values: { editable: true, timeout: 30, expect: 2, view: 'json' },
    });
    const bad = checkAttributes(run, { timeout: 'x', view: 'tree', colour: 'red' });
    expect(bad.ok).toBe(false);
    const code = getElement('code')!;
    expect(checkAttributes(code, { file: 'a.py', highlight: '1-x' }).ok).toBe(false);
    expect(checkAttributes(code, {}).ok).toBe(false);
    const ref = getElement('Ref')!;
    expect(checkAttributes(ref, { file: 'a.py', line: 51 })).toEqual({ ok: true, values: { file: 'a.py', line: 51 } });
  });

  it('reference JSON lists all elements with syntax and attributes', () => {
    const json = referenceJson();
    expect(json.elements).toHaveLength(ELEMENTS.length);
    expect(json.elements.find((e) => e.name === 'run')?.syntax).toContain('```run');
    expect(json.htmlTags).toEqual(['br', 'kbd', 'sub', 'sup']);
  });

  it('the skill contains the current element reference (AGT-2)', () => {
    const skill = readFileSync(join(repo, 'skill', 'SKILL.md'), 'utf8');
    expect(skill, 'skill/SKILL.md is out of date: run "npm run skill:build"').toBe(skillWithReference(skill));
  });

  it('each example of a block or component passes the validator', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-examples-'));
    mkdirSync(join(dir, '.git'));
    for (const el of ELEMENTS) {
      const file = join(dir, `${el.name}.mdx`);
      const body = el.parents ? getElement(el.parents[0]!)!.example : el.example;
      writeFileSync(file, `# Example\n\n${body}\n`);
      const { doc } = await buildDocument(file);
      // Only rule violations count; missing project files are expected in an empty folder.
      const ruleErrors = doc.diagnostics.filter(
        (d) => d.severity === 'error' && !['file', 'range', 'symbol-not-found', 'not-supported', 'diff-git', 'cwd'].includes(d.rule),
      );
      expect(ruleErrors, el.name).toEqual([]);
    }
  });
});
