// Fixture tests (A-19, P1-T16): valid files match snapshots; each invalid file gives its expected diagnostics.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDocument } from '../../src/server/pipeline';
import { summarize } from '../helpers/summarize';

const dir = join(import.meta.dirname, '..', 'fixtures');

describe('valid fixtures', () => {
  for (const name of readdirSync(join(dir, 'valid')).filter((f) => f.endsWith('.mdx'))) {
    it(name, async () => {
      const { doc } = await buildDocument(join(dir, 'valid', name));
      expect(doc.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      expect(summarize(doc)).toMatchSnapshot();
    });
  }
});

interface Expected {
  rule: string;
  line: number;
  severity: 'error' | 'warning';
}

describe('invalid fixtures', () => {
  for (const name of readdirSync(join(dir, 'invalid')).filter((f) => f.endsWith('.mdx'))) {
    it(name, async () => {
      const expected = JSON.parse(readFileSync(join(dir, 'invalid', name.replace(/\.mdx$/, '.expected.json')), 'utf8')) as Expected[];
      const { doc } = await buildDocument(join(dir, 'invalid', name));
      const got = doc.diagnostics.map((d) => ({ rule: d.rule, line: d.line, severity: d.severity }));
      for (const e of expected) expect(got).toContainEqual(e);
      // No error beyond the planted ones.
      const extraErrors = got.filter((g) => g.severity === 'error' && !expected.some((e) => e.rule === g.rule && e.line === g.line));
      expect(extraErrors).toEqual([]);
      // Each diagnostic has a hint, so an agent can correct the file (AGT-3).
      for (const d of doc.diagnostics) {
        expect(d.hint, `${d.rule} on line ${d.line} has no hint`).toBeTruthy();
        expect(d.column).toBeGreaterThan(0);
      }
    });
  }
});

describe('syntax hints (R-2)', () => {
  for (const name of ['syntax-lt.mdx', 'syntax-heading.mdx']) {
    it(`${name}: "<" in text gives the inline code hint`, async () => {
      const { doc } = await buildDocument(join(dir, 'invalid', name));
      expect(doc.diagnostics[0]?.hint).toContain('inline code');
    });
  }
});
