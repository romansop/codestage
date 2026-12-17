// Output viewer (section 8): live text during a run; after the run, the best view; a view switch; search; copy.
import { useEffect, useMemo, useState } from 'react';
import type { OutputView } from '../../shared/model';
import { classify, parseJsonLines, stripAnsi, type OutputKind } from '../../shared/classify';
import type { OutputChunk } from '../app/store';
import { CopyButton } from '../components/CopyButton';
import { LogView } from './LogView';
import { TableView } from './TableView';
import { TextView, countHits } from './TextView';
import { TreeView } from './TreeView';

interface Classified {
  kind: OutputKind;
  value: unknown;
}

const WORKER_FROM = 256 * 1024;
let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (c: Classified) => void>();

function classifyAsync(text: string): Promise<Classified> {
  if (text.length < WORKER_FROM || typeof Worker === 'undefined') return Promise.resolve(classifySync(text));
  if (!worker) {
    worker = new Worker(new URL('./classify.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number } & Classified>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  }
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ id, text });
  });
}

function classifySync(text: string): Classified {
  const kind = classify(text);
  if (kind === 'json' || kind === 'table') return { kind, value: JSON.parse(stripAnsi(text).trim()) };
  if (kind === 'log') return { kind, value: parseJsonLines(text) };
  return { kind, value: null };
}

const LABEL: Record<string, string> = { table: 'Table', json: 'Tree', log: 'Log', text: 'Text' };

function viewsFor(kind: OutputKind): ('table' | 'json' | 'log' | 'text')[] {
  if (kind === 'table') return ['table', 'json', 'text'];
  if (kind === 'json') return ['json', 'text'];
  if (kind === 'log') return ['log', 'text'];
  return ['text'];
}

export function OutputViewer({ chunks, live, view, truncated }: { chunks: OutputChunk[]; live: boolean; view: OutputView; truncated?: boolean }) {
  const stdout = useMemo(() => (live ? '' : chunks.filter((c) => c.stream === 'stdout').map((c) => c.data).join('')), [chunks, live]);
  const stderrCount = useMemo(() => chunks.filter((c) => c.stream === 'stderr').reduce((n, c) => n + c.data.length, 0), [chunks]);
  // The result belongs to one text; a new run gives a new text, so an old result is not used.
  const [result, setResult] = useState<{ text: string; c: Classified } | null>(null);
  const classified = !live && result?.text === stdout ? result.c : null;
  const [chosen, setChosen] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [hit, setHit] = useState(0);
  const [showErr, setShowErr] = useState(false);

  useEffect(() => {
    if (live) return;
    let cancelled = false;
    // Classification runs once the run has ended (OUT-2).
    void classifyAsync(stdout).then((c) => {
      if (!cancelled) setResult({ text: stdout, c });
    });
    return () => {
      cancelled = true;
    };
  }, [stdout, live]);

  const views = classified ? viewsFor(classified.kind) : ['text' as const];
  // The view attribute sets the first view when it is valid for the output (OUT-6).
  const preferred = view !== 'auto' && (views as string[]).includes(view) ? view : (views[0] ?? 'text');
  const current = chosen && (views as string[]).includes(chosen) ? chosen : preferred;
  const fullText = () => chunks.map((c) => stripAnsi(c.data)).join('');
  const hits = current === 'text' ? countHits(chunks, search) : 0;

  return (
    <div className="cs-output" data-view={current} data-kind={classified?.kind ?? (live ? 'live' : 'pending')}>
      <div className="cs-out-bar">
        <div className="cs-viewswitch" role="tablist" aria-label="Output view">
          {views.length > 1
            ? views.map((v) => (
                <button key={v} type="button" role="tab" aria-selected={v === current} className={v === current ? 'active' : ''} onClick={() => setChosen(v)}>
                  {LABEL[v]}
                </button>
              ))
            : null}
          {view !== 'auto' && classified && !(views as string[]).includes(view) ? (
            <span className="cs-muted" title={`view=${view} does not fit this output`}>
              {view} view not possible
            </span>
          ) : null}
        </div>
        <div className="cs-out-actions">
          <input
            type="search"
            className="cs-search"
            placeholder="Search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setHit(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setHit((h) => h + (e.shiftKey ? -1 : 1));
            }}
            aria-label="Search the output"
          />
          {search && current === 'text' ? <span className="cs-muted">{hits} lines</span> : null}
          <CopyButton text={fullText} label="Copy the full output" />
        </div>
      </div>
      {truncated ? <div className="cs-truncated">Output truncated: Codestage keeps the first 5 MB of a run.</div> : null}
      <div className="cs-out-body">
        {current === 'text' || !classified ? (
          <TextView chunks={chunks} live={live} search={search} activeHit={hit} />
        ) : current === 'table' ? (
          <TableView rows={classified.value as Record<string, unknown>[]} search={search} />
        ) : current === 'log' ? (
          <LogView rows={classified.value as Record<string, unknown>[]} search={search} />
        ) : (
          <TreeView value={classified.value} search={search} />
        )}
      </div>
      {current !== 'text' && stderrCount > 0 ? (
        <div className="cs-stderr-section">
          <button type="button" className="cs-btn" onClick={() => setShowErr(!showErr)} aria-expanded={showErr}>
            {showErr ? '▾' : '▸'} Standard error
          </button>
          {showErr ? <TextView chunks={chunks} live={false} only="stderr" /> : null}
        </div>
      ) : null}
    </div>
  );
}
