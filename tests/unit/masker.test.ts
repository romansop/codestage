// Secret masking (SEC-7, A-14).
import { describe, expect, it, vi } from 'vitest';
import { MASK, Masker } from '../../src/server/runner/masker';
import { secretValues } from '../../src/server/runner/env';
import { DEFAULT_FRONT_MATTER } from '../../src/server/pipeline/frontmatter';

describe('Masker', () => {
  it('masks exact values, built-in formats, and custom patterns', () => {
    const m = new Masker(['hunter22'], ['INT-[0-9]{4}']);
    expect(m.mask('pw hunter22 ok')).toBe(`pw ${MASK} ok`);
    expect(m.mask('key AKIAABCDEFGHIJKLMNOP')).toBe(`key ${MASK}`);
    expect(m.mask('ghp_' + 'a'.repeat(36))).toBe(MASK);
    expect(m.mask('Authorization: Bearer abc.def-123456')).toBe(`Authorization: Bearer ${MASK}`);
    expect(m.mask('password=topsecret1')).toBe(`password=${MASK}`);
    expect(m.mask('ticket INT-1234')).toBe(`ticket ${MASK}`);
    expect(m.mask('eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2Q')).toBe(MASK);
    expect(m.mask('nothing secret here')).toBe('nothing secret here');
  });

  it('masks a secret that is split across two chunks (line buffer)', () => {
    const out: string[] = [];
    const s = new Masker(['s3cr3t-value']).stream((t) => out.push(t));
    s.write('token: s3cr');
    s.write('3t-value\nnext');
    s.flush();
    expect(out.join('')).toBe(`token: ${MASK}\nnext`);
    expect(out.join('')).not.toContain('s3cr');
  });

  it('sends an incomplete line after 100 ms without new data', () => {
    vi.useFakeTimers();
    const out: string[] = [];
    const s = new Masker().stream((t) => out.push(t));
    s.write('Your name: ');
    expect(out).toEqual([]);
    vi.advanceTimersByTime(110);
    expect(out).toEqual(['Your name: ']);
    vi.useRealTimers();
  });
});

describe('secretValues', () => {
  it('takes secret-looking names with values of 6 or more characters from envFile and env', () => {
    const fm = { ...DEFAULT_FRONT_MATTER, env: { DB_PASSWORD: 'pa55word', LOG_LEVEL: 'debugging' } };
    expect(secretValues(fm, { API_TOKEN: 'tok-123456', SHORT_KEY: 'abc', HOST: 'example.org' }).sort()).toEqual(['pa55word', 'tok-123456']);
  });
});
