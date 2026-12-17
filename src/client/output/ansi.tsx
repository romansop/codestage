// Terminal colour codes to React spans (OUT-1).
import Anser from 'anser';
import type { ReactNode } from 'react';

export function ansiSpans(text: string, highlight?: string): ReactNode[] {
  // eslint-disable-next-line no-control-regex
  if (!/\u001b\[/.test(text)) return highlightText(text, highlight, 0);
  const parts = Anser.ansiToJson(text, { use_classes: true, remove_empty: true });
  const out: ReactNode[] = [];
  parts.forEach((p, i) => {
    const cls = [p.fg ? `${p.fg}-fg` : '', p.bg ? `${p.bg}-bg` : '', ...(p.decorations ?? []).map((d) => `ansi-${d}`)].filter(Boolean).join(' ');
    out.push(
      <span key={i} className={cls || undefined}>
        {highlightText(p.content, highlight, i)}
      </span>,
    );
  });
  return out;
}

function highlightText(text: string, q: string | undefined, key: number): ReactNode[] {
  if (!q) return [text];
  const lower = text.toLowerCase();
  const ql = q.toLowerCase();
  const out: ReactNode[] = [];
  let i = 0;
  let n = 0;
  for (;;) {
    const j = lower.indexOf(ql, i);
    if (j < 0) break;
    if (j > i) out.push(text.slice(i, j));
    out.push(
      <mark key={`${key}-${n++}`} className="cs-hit">
        {text.slice(j, j + q.length)}
      </mark>,
    );
    i = j + q.length;
  }
  out.push(text.slice(i));
  return out;
}
