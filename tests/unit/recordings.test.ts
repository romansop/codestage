// Recording key and store (A-13, REH-1, REH-3, R-7).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Recording } from '../../src/shared/model';
import { recordingKey } from '../../src/server/recordings/key';
import { RecordingStore } from '../../src/server/recordings/store';

describe('recordingKey', () => {
  it('changes when the command or the working directory changes', () => {
    const a = recordingKey('sync', 'python3 -m importer sync', '/p');
    expect(a).toMatch(/^sync-[0-9a-f]{12}$/);
    expect(recordingKey('sync', 'python3 -m importer sync', '/p')).toBe(a);
    expect(recordingKey('sync', 'python3 -m importer sync --json', '/p')).not.toBe(a);
    expect(recordingKey('sync', 'python3 -m importer sync', '/q')).not.toBe(a);
    expect(recordingKey(undefined, 'x', '/p')).toMatch(/^auto-/);
  });
});

function rec(key: string, over: Partial<Recording> = {}): Recording {
  return {
    version: 1,
    key,
    blockId: key.split('-')[0]!,
    command: 'echo hi',
    cwd: '/p',
    exitCode: 0,
    durationMs: 12,
    recordedAt: '2026-12-17T10:00:00.000Z',
    gitCommit: null,
    source: 'rehearse',
    chunks: [{ t: 1, s: 'o', d: 'hi\n' }],
    ...over,
  };
}

describe('RecordingStore', () => {
  it('saves next to the demo file, reads info and content, and keeps recordings out of git', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-rec-'));
    const demo = join(dir, 'talk.mdx');
    writeFileSync(demo, '# x');
    const store = new RecordingStore(demo);
    expect(store.info('a-000000000000')).toBeNull();
    store.save(rec('a-000000000000'));
    expect(existsSync(join(dir, '.codestage', 'talk.mdx', 'a-000000000000.json'))).toBe(true);
    expect(readFileSync(join(dir, '.codestage', '.gitignore'), 'utf8')).toContain('*');
    expect(store.info('a-000000000000')).toEqual({ key: 'a-000000000000', recordedAt: '2026-12-17T10:00:00.000Z', exitCode: 0, durationMs: 12 });
    expect((await store.load('a-000000000000'))?.chunks[0]?.d).toBe('hi\n');
    // No temporary files stay.
    expect(readdirSync(store.dir).filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });

  it('sees a new recording of the same key (cache by modification time)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-rec-'));
    const store = new RecordingStore(join(dir, 'd.mdx'));
    store.save(rec('b-000000000000', { exitCode: 0 }));
    expect(store.info('b-000000000000')?.exitCode).toBe(0);
    await new Promise((r) => setTimeout(r, 20));
    store.save(rec('b-000000000000', { exitCode: 3, recordedAt: '2026-12-18T10:00:00.000Z' }));
    expect(store.info('b-000000000000')?.recordedAt).toBe('2026-12-18T10:00:00.000Z');
  });

  it('refuses keys that could leave the folder, and prunes unused recordings', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-rec-'));
    const store = new RecordingStore(join(dir, 'd.mdx'));
    expect(() => store.save(rec('../../etc-000000000000'))).toThrow();
    expect(store.info('../x-000000000000')).toBeNull();
    store.save(rec('keep-000000000000'));
    store.save(rec('old-000000000000'));
    expect(store.prune(new Set(['keep-000000000000']))).toEqual(['old-000000000000']);
    expect(store.keys()).toEqual(['keep-000000000000']);
  });
});
