// Line sets (FMT-6): "12", "40-72", "1-3,7,10-12".

export interface LineRange {
  start: number;
  end: number;
}

export type LineSetResult = { ok: true; ranges: LineRange[] } | { ok: false; message: string };

export function parseLineSet(text: string): LineSetResult {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, message: 'The line set is empty' };
  const ranges: LineRange[] = [];
  for (const part of trimmed.split(',')) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!m) return { ok: false, message: `"${part.trim()}" is not a line number or a range such as 10-12` };
    const start = Number(m[1]);
    const end = m[2] === undefined ? start : Number(m[2]);
    if (start < 1) return { ok: false, message: 'Line numbers start at 1' };
    if (end < start) return { ok: false, message: `In "${part.trim()}" the end is before the start` };
    ranges.push({ start, end });
  }
  return { ok: true, ranges };
}

export function lineSetToSet(ranges: LineRange[]): Set<number> {
  const set = new Set<number>();
  for (const r of ranges) for (let n = r.start; n <= r.end; n++) set.add(n);
  return set;
}

/** `lines` must be one continuous range (EL-CODE-2). */
export function singleRange(ranges: LineRange[]): LineRange | null {
  if (ranges.length !== 1) return null;
  return ranges[0] ?? null;
}
