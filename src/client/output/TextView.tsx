// Text view: both streams in order, standard error tinted, colours, follow mode, search (OUT-1, OUT-7, OUT-8).
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { OutputChunk } from '../app/store';
import { ansiSpans } from './ansi';

export interface TextLine {
  text: string;
  stream: 'stdout' | 'stderr';
}

export function toLines(chunks: OutputChunk[], only?: 'stdout' | 'stderr'): TextLine[] {
  const lines: TextLine[] = [];
  let open: TextLine | null = null;
  for (const c of chunks) {
    if (only && c.stream !== only) continue;
    const parts = c.data.replace(/\r\n/g, '\n').split('\n');
    parts.forEach((p, i) => {
      // A carriage return redraws the line: keep the last state (progress bars).
      const text = p.includes('\r') ? p.slice(p.lastIndexOf('\r') + 1) : p;
      if (i === 0 && open && open.stream === c.stream) {
        open.text = p.includes('\r') ? text : open.text + text;
      } else {
        open = { text, stream: c.stream };
        lines.push(open);
      }
    });
    // The text after the last line end is an open line; a new chunk of the same stream continues it.
    if (c.data.endsWith('\n')) {
      lines.pop();
      open = null;
    }
  }
  return lines;
}

const VIRTUAL_FROM = 400;
const ROW = 20;

export function TextView({
  chunks,
  live,
  search,
  activeHit,
  only,
}: {
  chunks: OutputChunk[];
  live: boolean;
  search?: string;
  activeHit?: number;
  only?: 'stdout' | 'stderr';
}) {
  const lines = useMemo(() => toLines(chunks, only), [chunks, only]);
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const virtual = lines.length > VIRTUAL_FROM;
  // eslint-disable-next-line react-hooks/incompatible-library -- the virtualizer is used only in this component
  const v = useVirtualizer({
    count: virtual ? lines.length : 0,
    getScrollElement: () => box.current,
    estimateSize: () => ROW,
    overscan: 30,
  });

  // Follow new output; stop when the presenter scrolls up (OUT-1).
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (el && live && follow.current) el.scrollTop = el.scrollHeight;
  }, [lines, live]);

  const hits = useMemo(() => {
    if (!search) return [] as number[];
    const q = search.toLowerCase();
    return lines.flatMap((l, i) => (l.text.toLowerCase().includes(q) ? [i] : []));
  }, [lines, search]);
  useEffect(() => {
    if (activeHit === undefined || !hits.length) return;
    const idx = hits[((activeHit % hits.length) + hits.length) % hits.length]!;
    if (virtual) v.scrollToIndex(idx, { align: 'center' });
    else box.current?.querySelector(`[data-ln="${idx}"]`)?.scrollIntoView({ block: 'center' });
  }, [activeHit, hits, virtual, v]);

  const row = (l: TextLine, i: number) => (
    <div key={i} data-ln={i} className={`cs-out-line${l.stream === 'stderr' ? ' cs-stderr' : ''}`}>
      {ansiSpans(l.text, search) as never}
      {'\n'}
    </div>
  );

  if (lines.length === 0) {
    return <div className="cs-out-empty">{live ? 'Waiting for output…' : 'No output.'}</div>;
  }
  return (
    <div className="cs-out-text" ref={box} onScroll={onScroll} data-hits={hits.length}>
      {virtual ? (
        <div style={{ height: v.getTotalSize(), position: 'relative' }}>
          {v.getVirtualItems().map((item) => (
            <div key={item.key} style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${item.start}px)`, height: ROW }}>
              {row(lines[item.index]!, item.index)}
            </div>
          ))}
        </div>
      ) : (
        lines.map(row)
      )}
    </div>
  );
}

export function countHits(chunks: OutputChunk[], search: string, only?: 'stdout' | 'stderr'): number {
  if (!search) return 0;
  const q = search.toLowerCase();
  return toLines(chunks, only).filter((l) => l.text.toLowerCase().includes(q)).length;
}
