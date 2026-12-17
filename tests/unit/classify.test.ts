// Output classification (A-12, OUT-2).
import { describe, expect, it } from 'vitest';
import { classify, detectLogFields, normalizeLevel, parseJsonLines, stripAnsi, validViews } from '../../src/shared/classify';

describe('classify', () => {
  it.each([
    ['', 'text'],
    ['hello world', 'text'],
    ['{"a": 1}', 'json'],
    ['[1, 2, 3]', 'json'],
    ['[]', 'json'],
    ['[{"a": 1}, {"a": 2}]', 'table'],
    ['[{"a": 1}, 2]', 'json'],
    ['42', 'text'],
    ['"just a string"', 'text'],
    ['{"a": 1}\n{"a": 2}\n', 'log'],
    ['{"a": 1}\n', 'json'],
    ['{"a": 1}\nnot json\n', 'text'],
    ['[1]\n[2]\n', 'text'],
    ['\u001b[32m{"a": 1}\u001b[0m', 'json'],
    ['  \n {"a": [1, {"b": null}]} \n', 'json'],
  ])('%j → %s', (input, kind) => {
    expect(classify(input)).toBe(kind);
  });

  it('removes colour codes', () => {
    expect(stripAnsi('\u001b[1;31mred\u001b[0m \u001b]8;;http://x\u0007link\u001b]8;;\u0007')).toBe('red link');
  });

  it('lists the valid views', () => {
    expect(validViews('[{"a":1}]')).toEqual(['table', 'json', 'text']);
    expect(validViews('x')).toEqual(['text']);
  });

  it('detects the fields of a log', () => {
    const rows = parseJsonLines('{"ts": 1, "levelname": "WARNING", "msg": "m"}\n{"ts": 2, "levelname": "INFO", "msg": "n"}');
    expect(rows).toHaveLength(2);
    expect(detectLogFields(rows)).toEqual({ time: 'ts', level: 'levelname', message: 'msg' });
    expect(normalizeLevel('WARNING')).toBe('warning');
    expect(normalizeLevel(50)).toBe('error');
    expect(normalizeLevel('crit')).toBe('error');
  });
});
