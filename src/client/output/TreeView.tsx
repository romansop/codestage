// Tree view (OUT-3): nodes collapse; the first two levels open; counts; a colour per type; copy a value.
import { useState } from 'react';
import { CopyButton } from '../components/CopyButton';

const PAGE = 200;

function Value({ v, search }: { v: unknown; search?: string }) {
  const hit = (s: string) => (search && s.toLowerCase().includes(search.toLowerCase()) ? ' cs-hit-node' : '');
  if (v === null) return <span className="cs-j-null">null</span>;
  switch (typeof v) {
    case 'string':
      return <span className={`cs-j-str${hit(v)}`}>{JSON.stringify(v)}</span>;
    case 'number':
      return <span className={`cs-j-num${hit(String(v))}`}>{String(v)}</span>;
    case 'boolean':
      return <span className="cs-j-bool">{String(v)}</span>;
    default:
      return <span>{String(v)}</span>;
  }
}

function Node({ name, v, depth, search }: { name?: string; v: unknown; depth: number; search?: string }) {
  const isObj = typeof v === 'object' && v !== null;
  const [open, setOpen] = useState(depth < 2);
  const [shown, setShown] = useState(PAGE);
  const key = name !== undefined ? <span className="cs-j-key">{name}: </span> : null;
  if (!isObj) {
    return (
      <div className="cs-j-row">
        {key}
        <Value v={v} search={search} />
      </div>
    );
  }
  const arr = Array.isArray(v);
  const entries: [string, unknown][] = arr ? (v as unknown[]).map((x, i) => [String(i), x]) : Object.entries(v as object);
  const count = arr ? `${entries.length} item${entries.length === 1 ? '' : 's'}` : `${entries.length} key${entries.length === 1 ? '' : 's'}`;
  return (
    <div className="cs-j-node">
      <div className="cs-j-row">
        <button type="button" className="cs-j-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? '▾' : '▸'}
        </button>
        {key}
        <span className="cs-j-brace">{arr ? '[' : '{'}</span>
        {!open ? (
          <>
            <span className="cs-j-count">{count}</span>
            <span className="cs-j-brace">{arr ? ']' : '}'}</span>
          </>
        ) : null}
        <span className="cs-j-copy">
          <CopyButton text={() => JSON.stringify(v, null, 2)} label="Copy this value" />
        </span>
      </div>
      {open ? (
        <div className="cs-j-children">
          {entries.slice(0, shown).map(([k, x]) => (
            <Node key={k} name={arr ? undefined : k} v={x} depth={depth + 1} search={search} />
          ))}
          {entries.length > shown ? (
            <button type="button" className="cs-btn" onClick={() => setShown(shown + PAGE * 5)}>
              Show more ({entries.length - shown} more)
            </button>
          ) : null}
          <div className="cs-j-brace">{arr ? ']' : '}'}</div>
        </div>
      ) : null}
    </div>
  );
}

export function TreeView({ value, search }: { value: unknown; search?: string }) {
  return (
    <div className="cs-out-tree">
      <Node v={value} depth={0} search={search} />
    </div>
  );
}
