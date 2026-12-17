// Symbol lookup (EL-CODE-7, EL-CODE-8, EL-CODE-9, D-9).
import { describe, expect, it } from 'vitest';
import { findPythonSymbol } from '../../src/server/symbols/python';
import { findKeyPath } from '../../src/server/symbols/yamlKeys';
import { findHeading } from '../../src/server/symbols/markdown';
import { rankNames, symbolKind } from '../../src/server/symbols';

const py = `import os

class RetryPolicy:
    """Doc."""
    max_tries = 3

    @staticmethod
    @other(1)
    def backoff(n: int) -> float:
        match n:
            case 0: return 0.0
        return 2 ** n

    async def run[T](self, fn) -> T:
        return await fn()

    class Inner:
        def deep(self):
            pass

def top():
    pass
`;

describe('Python', () => {
  it('finds a class, a method with decorators, an async generic method, a nested class, a function', async () => {
    expect(await findPythonSymbol(py, 'RetryPolicy')).toEqual({ ok: true, start: 3, end: 19 });
    expect(await findPythonSymbol(py, 'RetryPolicy.backoff')).toEqual({ ok: true, start: 7, end: 12 });
    expect(await findPythonSymbol(py, 'RetryPolicy.run')).toEqual({ ok: true, start: 14, end: 15 });
    expect(await findPythonSymbol(py, 'RetryPolicy.Inner.deep')).toEqual({ ok: true, start: 18, end: 19 });
    expect(await findPythonSymbol(py, 'top')).toEqual({ ok: true, start: 21, end: 22 });
  });

  it('lists the names that exist when a symbol is missing', async () => {
    const r = await findPythonSymbol(py, 'RetryPolicy.backof');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.names).toEqual(['RetryPolicy', 'RetryPolicy.backoff', 'RetryPolicy.run', 'RetryPolicy.Inner', 'RetryPolicy.Inner.deep', 'top']);
    expect(!r.ok && rankNames('RetryPolicy.backof', r.names)[0]).toBe('RetryPolicy.backoff');
  });

  it('follows the code when lines are added above it', async () => {
    const moved = '# new line\n# another\n' + py;
    expect(await findPythonSymbol(moved, 'RetryPolicy.backoff')).toEqual({ ok: true, start: 9, end: 14 });
  });
});

const yaml = `service:
  name: importer
retry:
  max_tries: 4
  delays:
    - 0.5
    - 1.0
  note: |
    multi
    line
sources:
  - name: a
    path: x
  - name: b
`;

describe('YAML and JSON', () => {
  it('finds nested keys, list items, and block scalars', () => {
    expect(findKeyPath(yaml, 'retry')).toEqual({ ok: true, start: 3, end: 10 });
    expect(findKeyPath(yaml, 'retry.delays')).toEqual({ ok: true, start: 5, end: 7 });
    expect(findKeyPath(yaml, 'retry.delays.1')).toEqual({ ok: true, start: 7, end: 7 });
    expect(findKeyPath(yaml, 'retry.note')).toEqual({ ok: true, start: 8, end: 10 });
    expect(findKeyPath(yaml, 'sources.0')).toEqual({ ok: true, start: 12, end: 13 });
    expect(findKeyPath(yaml, 'sources.1.name')).toEqual({ ok: true, start: 14, end: 14 });
  });

  it('lists the keys that exist when a key is missing', () => {
    const r = findKeyPath(yaml, 'retry.delay');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.names).toEqual(['retry.max_tries', 'retry.delays', 'retry.note']);
    expect(findKeyPath(yaml, 'sources.5').ok).toBe(false);
    expect(findKeyPath(yaml, 'sources.name').ok).toBe(false);
  });

  it('works for JSON indented with tabs', () => {
    const json = '{\n\t"a": {\n\t\t"b": [1, 2],\n\t\t"c": {\n\t\t\t"d": true\n\t\t}\n\t}\n}\n';
    expect(findKeyPath(json, 'a.c')).toEqual({ ok: true, start: 4, end: 6 });
    expect(findKeyPath(json, 'a.b')).toEqual({ ok: true, start: 3, end: 3 });
  });
});

const md = `# Title

Intro.

## Usage

Text.

\`\`\`bash
# not a heading
\`\`\`

### Details

More.

## Usage

Second.

## Other
`;

describe('Markdown', () => {
  it('finds a heading and its section, case-insensitive, ignoring # in code', () => {
    const r = findHeading(md, 'usage');
    expect(r).toMatchObject({ ok: true, start: 5, end: 15 });
    expect(r.ok && r.warning).toContain('2 headings');
    expect(findHeading(md, 'Details')).toEqual({ ok: true, start: 13, end: 15 });
    expect(findHeading(md, 'Other')).toEqual({ ok: true, start: 21, end: 21 });
  });

  it('lists the headings when the heading is missing', () => {
    const r = findHeading(md, 'not a heading');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.names).toEqual(['Title', 'Usage', 'Details', 'Usage', 'Other']);
  });
});

describe('file type', () => {
  it('selects the lookup by extension', () => {
    expect(symbolKind('a.py')).toBe('python');
    expect(symbolKind('a.yml')).toBe('keys');
    expect(symbolKind('a.JSON')).toBe('keys');
    expect(symbolKind('README.md')).toBe('markdown');
    expect(symbolKind('a.ts')).toBeNull();
  });
});
