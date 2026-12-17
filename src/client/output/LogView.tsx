// Log view (OUT-5): one row per line; time, level, message; a row expands; filter by text and level.
import { useMemo, useState } from 'react';
import { detectLogFields, normalizeLevel } from '../../shared/classify';

const PAGE = 500;
const LEVELS = ['debug', 'info', 'warning', 'error'] as const;

export function LogView({ rows, search }: { rows: Record<string, unknown>[]; search?: string }) {
  const fields = useMemo(() => detectLogFields(rows), [rows]);
  const [level, setLevel] = useState<string>('all');
  const [filter, setFilter] = useState('');
  const [openRows, setOpen] = useState<Set<number>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const q = (filter || search || '').toLowerCase();
  const list = useMemo(
    () =>
      rows
        .map((r, i) => ({ r, i, lvl: fields.level ? normalizeLevel(r[fields.level]) : 'info' }))
        .filter((x) => (level === 'all' ? true : LEVELS.indexOf(x.lvl as (typeof LEVELS)[number]) >= LEVELS.indexOf(level as (typeof LEVELS)[number])))
        .filter((x) => !q || JSON.stringify(x.r).toLowerCase().includes(q)),
    [rows, fields, level, q],
  );
  const toggle = (i: number) => {
    const next = new Set(openRows);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setOpen(next);
  };
  const str = (v: unknown) => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v));
  return (
    <div className="cs-out-log">
      <div className="cs-out-tools">
        <input
          type="search"
          placeholder="Filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter log lines"
        />
        <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Minimum level">
          <option value="all">All levels</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l} and higher
            </option>
          ))}
        </select>
        <span className="cs-muted">
          {list.length} of {rows.length} lines
        </span>
      </div>
      <div className="cs-log-rows">
        {list.slice(0, shown).map(({ r, i, lvl }) => {
          const rest = Object.fromEntries(Object.entries(r).filter(([k]) => k !== fields.time && k !== fields.level && k !== fields.message));
          return (
            <div key={i} className={`cs-log-row cs-log-${lvl}`}>
              <button type="button" className="cs-log-main" onClick={() => toggle(i)} aria-expanded={openRows.has(i)}>
                <span className="cs-log-time">{fields.time ? str(r[fields.time]) : ''}</span>
                <span className={`cs-log-level cs-lvl-${lvl}`}>{fields.level ? str(r[fields.level]) : ''}</span>
                <span className="cs-log-msg">{fields.message ? str(r[fields.message]) : JSON.stringify(r)}</span>
                {Object.keys(rest).length ? <span className="cs-log-extra">{JSON.stringify(rest)}</span> : null}
              </button>
              {openRows.has(i) ? <pre className="cs-log-detail">{JSON.stringify(r, null, 2)}</pre> : null}
            </div>
          );
        })}
        {list.length > shown ? (
          <button type="button" className="cs-btn" onClick={() => setShown(shown + PAGE * 4)}>
            Show more
          </button>
        ) : null}
      </div>
    </div>
  );
}
