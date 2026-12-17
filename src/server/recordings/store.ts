// Recording store (A-13, D-10): one JSON file per key in <demo folder>/.codestage/<demo file name>/.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { Recording, RecordingInfo } from '../../shared/model';

const KEY = /^[A-Za-z0-9_-]{1,80}-[0-9a-f]{12}$/;

export class RecordingStore {
  readonly dir: string;
  private readonly root: string;
  private cache = new Map<string, { mtimeMs: number; info: RecordingInfo }>();

  constructor(demoFile: string) {
    this.root = join(dirname(demoFile), '.codestage');
    this.dir = join(this.root, basename(demoFile));
  }

  private file(key: string): string | null {
    return KEY.test(key) ? join(this.dir, `${key}.json`) : null;
  }

  /** Metadata for the document model (RecordingInfo); null when there is no recording. */
  info(key: string): RecordingInfo | null {
    const f = this.file(key);
    if (!f) return null;
    let mtimeMs: number;
    try {
      mtimeMs = statSync(f).mtimeMs;
    } catch {
      this.cache.delete(key);
      return null;
    }
    const hit = this.cache.get(key);
    if (hit && hit.mtimeMs === mtimeMs) return hit.info;
    try {
      const r = JSON.parse(readFileSync(f, 'utf8')) as Recording;
      const info: RecordingInfo = { key, recordedAt: r.recordedAt, exitCode: r.exitCode, durationMs: r.durationMs };
      this.cache.set(key, { mtimeMs, info });
      return info;
    } catch {
      return null;
    }
  }

  async load(key: string): Promise<Recording | null> {
    const f = this.file(key);
    if (!f) return null;
    try {
      return JSON.parse(await readFile(f, 'utf8')) as Recording;
    } catch {
      return null;
    }
  }

  /** Writes to a temporary file and renames it, so that a reader never sees half a file. */
  save(rec: Recording): void {
    const f = this.file(rec.key);
    if (!f) throw new Error(`Invalid recording key: ${rec.key}`);
    if (!existsSync(this.root)) {
      mkdirSync(this.root, { recursive: true });
      // Recordings contain output of the project: git ignores the folder, also without `codestage init` (R-7).
      writeFileSync(join(this.root, '.gitignore'), '# Written by Codestage: recordings stay out of git.\n*\n');
    }
    mkdirSync(this.dir, { recursive: true });
    const tmp = `${f}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(rec));
    renameSync(tmp, f);
    this.cache.delete(rec.key);
  }

  keys(): string[] {
    try {
      return readdirSync(this.dir)
        .filter((n) => n.endsWith('.json'))
        .map((n) => n.slice(0, -5))
        .filter((k) => KEY.test(k));
    } catch {
      return [];
    }
  }

  /** Deletes recordings whose key matches no current block (A-13). Returns the deleted keys. */
  prune(keep: Set<string>): string[] {
    const removed: string[] = [];
    for (const k of this.keys()) {
      if (keep.has(k)) continue;
      rmSync(join(this.dir, `${k}.json`), { force: true });
      this.cache.delete(k);
      removed.push(k);
    }
    return removed;
  }
}
