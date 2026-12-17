// Table view (OUT-4): one row per object, one column per key, nested values as compact JSON, sort by column.
import { useMemo, useState } from 'react';

const PAGE = 300;

function cell(v: unknown): { text: string; kind: string } {
  if (v === null) return { text: 'null', kind: 'null' };
  if (v === undefined) return { text: '', kind: 'none' };
  if (typeof v === 'object') return { text: JSON.stringify(v), kind: 'nested' };
  return { text: String(v), kind: typeof v };
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(typeof a === 'object' ? JSON.stringify(a) : a).localeCompare(String(typeof b === 'object' ? JSON.stringify(b) : b), undefined, {
    numeric: true,
  });
}

export function TableView({ rows, search }: { rows: Record<string, unknown>[]; search?: string }) {
  const columns = useMemo(() => {
    const seen = new Set<string>();
    for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
    return [...seen];
  }, [rows]);
  const [sort, setSort] = useState<{ col: string; dir: 1 | -1 } | null>(null);
  const [shown, setShown] = useState(PAGE);
  const sorted = useMemo(() => {
    let list = rows;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
    }
    if (!sort) return list;
    return [...list].sort((a, b) => compare(a[sort.col], b[sort.col]) * sort.dir);
  }, [rows, sort, search]);
  return (
    <div className="cs-out-table">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c}
                onClick={() => setSort(sort?.col === c ? (sort.dir === 1 ? { col: c, dir: -1 } : null) : { col: c, dir: 1 })}
                aria-sort={sort?.col === c ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                title="Sort"
              >
                {c}
                <span className="cs-sort">{sort?.col === c ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map((r, i) => (
            <tr key={i}>
              {columns.map((c) => {
                const { text, kind } = cell(r[c]);
                return (
                  <td key={c} className={`cs-t-${kind}`} title={text.length > 80 ? text : undefined}>
                    {text.length > 120 ? text.slice(0, 117) + '…' : text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="cs-out-foot">
        {sorted.length} row{sorted.length === 1 ? '' : 's'}
        {sorted.length > shown ? (
          <button type="button" className="cs-btn" onClick={() => setShown(shown + PAGE * 5)}>
            Show more
          </button>
        ) : null}
      </div>
    </div>
  );
}
