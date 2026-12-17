// Output classification (docs/ARCHITECTURE.md A-12, OUT-2). Pure; runs in the browser and in tests.

export type OutputKind = 'json' | 'table' | 'log' | 'text';

// CSI, OSC, and single-character escape sequences.
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI, '');
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function classify(stdout: string): OutputKind {
  const text = stripAnsi(stdout).trim();
  if (text === '') return 'text';
  const first = text[0];
  if (first === '{' || first === '[' || first === '"' || /^-?\d/.test(text) || /^(true|false|null)$/.test(text)) {
    try {
      const value: unknown = JSON.parse(text);
      if (Array.isArray(value) && value.length > 0 && value.every(isPlainObject)) return 'table';
      // A bare number or word is plain text for a presenter, not a JSON tree.
      if (typeof value === 'object' && value !== null) return 'json';
      return 'text';
    } catch {
      // not one JSON value
    }
  }
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length >= 2 && lines.every(isJsonObjectLine)) return 'log';
  return 'text';
}

function isJsonObjectLine(line: string): boolean {
  const t = line.trim();
  if (t[0] !== '{') return false;
  try {
    return isPlainObject(JSON.parse(t));
  } catch {
    return false;
  }
}

/** The views that are valid for a text, for the view switch (OUT-6). Text is always valid. */
export function validViews(stdout: string): OutputKind[] {
  const kind = classify(stdout);
  if (kind === 'table') return ['table', 'json', 'text'];
  if (kind === 'json') return ['json', 'text'];
  if (kind === 'log') return ['log', 'text'];
  return ['text'];
}

export function parseJsonLines(text: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const line of stripAnsi(text).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try {
      const v: unknown = JSON.parse(t);
      if (isPlainObject(v)) out.push(v);
    } catch {
      // skip
    }
  }
  return out;
}

const TIME_FIELDS = ['timestamp', 'time', 'ts', '@timestamp', 'asctime', 'date'];
const LEVEL_FIELDS = ['level', 'levelname', 'severity', 'lvl', 'log.level'];
const MESSAGE_FIELDS = ['message', 'msg', 'event', 'text'];

export interface LogFields {
  time?: string;
  level?: string;
  message?: string;
}

function findField(obj: Record<string, unknown>, names: string[]): string | undefined {
  for (const n of names) if (n in obj) return n;
  const lower = new Map(Object.keys(obj).map((k) => [k.toLowerCase(), k]));
  for (const n of names) {
    const k = lower.get(n);
    if (k) return k;
  }
  return undefined;
}

/** Finds the time, level, and message fields by their usual names (A-12, OUT-5). */
export function detectLogFields(rows: Record<string, unknown>[]): LogFields {
  const sample = rows.slice(0, 50);
  const pick = (names: string[]) => {
    for (const r of sample) {
      const f = findField(r, names);
      if (f) return f;
    }
    return undefined;
  };
  return { time: pick(TIME_FIELDS), level: pick(LEVEL_FIELDS), message: pick(MESSAGE_FIELDS) };
}

export function normalizeLevel(v: unknown): string {
  if (typeof v === 'number') {
    if (v >= 50) return 'error';
    if (v >= 40) return 'warning';
    if (v >= 30) return 'info';
    return 'debug';
  }
  const s = String(v ?? '').toLowerCase();
  if (s.startsWith('warn')) return 'warning';
  if (s.startsWith('err') || s === 'critical' || s === 'fatal' || s === 'crit') return 'error';
  if (s.startsWith('debug') || s === 'trace') return 'debug';
  if (s.startsWith('info') || s === 'notice') return 'info';
  return s || 'info';
}
