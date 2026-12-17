// Attribute parser and line sets (FMT-6, P1-T1).
import { describe, expect, it } from 'vitest';
import { parseAttributes } from '../../src/shared/attrs';
import { lineSetToSet, parseLineSet, singleRange } from '../../src/shared/lineset';

describe('parseAttributes', () => {
  it('reads name=value, quoted values, and bare flags', () => {
    const r = parseAttributes(`file=src/a.py editable title="Retry with backoff" mark='2 **' lines=1-3`);
    expect(r.ok && r.attrs.map((a) => [a.name, a.value])).toEqual([
      ['file', 'src/a.py'],
      ['editable', true],
      ['title', 'Retry with backoff'],
      ['mark', '2 **'],
      ['lines', '1-3'],
    ]);
  });

  it('supports escaped quotes inside quoted values', () => {
    const r = parseAttributes(`title="say \\"hi\\""`);
    expect(r.ok && r.attrs[0]!.value).toBe('say "hi"');
  });

  it('returns the offset of each attribute', () => {
    const r = parseAttributes(`  a=1 b`);
    expect(r.ok && r.attrs.map((a) => a.offset)).toEqual([2, 6]);
  });

  it('reports an unclosed quote', () => {
    const r = parseAttributes(`title="open`);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain('no closing');
  });

  it('reports = without a value', () => {
    expect(parseAttributes('file=').ok).toBe(false);
  });

  it('reports a character that cannot start a name', () => {
    const r = parseAttributes('{1,3}');
    expect(r.ok).toBe(false);
  });

  it('accepts an empty text', () => {
    expect(parseAttributes('')).toEqual({ ok: true, attrs: [] });
  });
});

describe('line sets', () => {
  it('parses single lines, ranges, and lists', () => {
    const r = parseLineSet('1-3,7, 10-12');
    expect(r.ok && r.ranges).toEqual([
      { start: 1, end: 3 },
      { start: 7, end: 7 },
      { start: 10, end: 12 },
    ]);
    expect(r.ok && [...lineSetToSet(r.ranges)]).toEqual([1, 2, 3, 7, 10, 11, 12]);
  });

  it('rejects reversed ranges, zero, and words', () => {
    expect(parseLineSet('5-2').ok).toBe(false);
    expect(parseLineSet('0').ok).toBe(false);
    expect(parseLineSet('a-b').ok).toBe(false);
    expect(parseLineSet('').ok).toBe(false);
  });

  it('singleRange accepts exactly one range', () => {
    const one = parseLineSet('40-72');
    const two = parseLineSet('1,3');
    expect(one.ok && singleRange(one.ranges)).toEqual({ start: 40, end: 72 });
    expect(two.ok && singleRange(two.ranges)).toBeNull();
  });
});
