// The terminal prefill waits for the prompt and never mixes with the input of the presenter (EL-TERM-2).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PREFILL_MAX_MS, PREFILL_QUIET_MS, Prefill } from '../../src/server/ws/terminals';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('Prefill', () => {
  it('types the text when the shell output has been quiet, once, with line ends as spaces', () => {
    const out: string[] = [];
    const p = new Prefill('python3 -m app\n--json', (d) => out.push(d));
    p.output();
    vi.advanceTimersByTime(PREFILL_QUIET_MS - 1);
    p.output(); // more prompt text: wait again
    vi.advanceTimersByTime(PREFILL_QUIET_MS - 1);
    expect(out).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(out).toEqual(['python3 -m app --json']);
    p.output();
    vi.advanceTimersByTime(PREFILL_MAX_MS);
    expect(out).toHaveLength(1);
  });

  it('types the text after the longest wait when the shell prints nothing', () => {
    const out: string[] = [];
    new Prefill('ls', (d) => out.push(d));
    vi.advanceTimersByTime(PREFILL_MAX_MS);
    expect(out).toEqual(['ls']);
  });

  it('puts early input of the presenter after the prefill', () => {
    const out: string[] = [];
    const p = new Prefill('ask', (d) => out.push(d));
    p.input('\x15');
    p.input('export A=1');
    expect(out).toEqual(['ask', '\x15', 'export A=1']);
    vi.advanceTimersByTime(PREFILL_MAX_MS);
    expect(out).toHaveLength(3);
  });

  it('writes nothing for an empty body, and nothing after cancel', () => {
    const out: string[] = [];
    new Prefill('', (d) => out.push(d));
    const p = new Prefill('ls', (d) => out.push(d));
    p.cancel();
    vi.advanceTimersByTime(PREFILL_MAX_MS);
    expect(out).toEqual([]);
  });
});
