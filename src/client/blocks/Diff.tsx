// Diff viewer (EL-DIFF-3, EL-DIFF-4): unified and split views, line numbers of both versions, file list, collapse.
import { useState } from 'react';
import type { DiffBlock, DiffFile, DiffHunk, DiffLine } from '../../shared/model';
import { Tokens } from './CodeLines';
import { Frame } from './Frame';
import { registerBlockView } from './BlockHost';

const BIG_FILE = 400; // lines; larger files start collapsed when the diff has more than one file

function Counts({ f }: { f: { additions: number; deletions: number } }) {
  return (
    <span className="cs-diff-counts">
      <span className="cs-add-n">+{f.additions}</span> <span className="cs-del-n">−{f.deletions}</span>
    </span>
  );
}

function Unified({ hunk }: { hunk: DiffHunk }) {
  return (
    <>
      <tr className="cs-diff-hunk">
        <td colSpan={4}>{hunk.header}</td>
      </tr>
      {hunk.lines.map((l, i) => (
        <tr key={i} className={`cs-diff-${l.kind}`}>
          <td className="cs-dln">{l.oldNo ?? ''}</td>
          <td className="cs-dln">{l.newNo ?? ''}</td>
          <td className="cs-diff-sign">{l.kind === 'add' ? '+' : l.kind === 'del' ? '−' : ' '}</td>
          <td className="cs-diff-code">
            <Tokens tokens={l.tokens} />
          </td>
        </tr>
      ))}
    </>
  );
}

/** Pairs deleted and added lines of one change, so that they stand side by side. */
function pairs(lines: DiffLine[]): [DiffLine | null, DiffLine | null][] {
  const out: [DiffLine | null, DiffLine | null][] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i]!;
    if (l.kind === 'ctx') {
      out.push([l, l]);
      i++;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i]!.kind === 'del') dels.push(lines[i++]!);
    while (i < lines.length && lines[i]!.kind === 'add') adds.push(lines[i++]!);
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) out.push([dels[k] ?? null, adds[k] ?? null]);
  }
  return out;
}

function Side({ l, side }: { l: DiffLine | null; side: 'old' | 'new' }) {
  if (!l) {
    return (
      <>
        <td className="cs-dln cs-diff-empty" />
        <td className="cs-diff-code cs-diff-empty" />
      </>
    );
  }
  const kind = l.kind === 'ctx' ? 'ctx' : l.kind;
  return (
    <>
      <td className={`cs-dln cs-diff-${kind}`}>{side === 'old' ? l.oldNo : l.newNo}</td>
      <td className={`cs-diff-code cs-diff-${kind}`}>
        <Tokens tokens={l.tokens} />
      </td>
    </>
  );
}

function Split({ hunk }: { hunk: DiffHunk }) {
  return (
    <>
      <tr className="cs-diff-hunk">
        <td colSpan={4}>{hunk.header}</td>
      </tr>
      {pairs(hunk.lines).map(([a, b], i) => (
        <tr key={i}>
          <Side l={a} side="old" />
          <Side l={b} side="new" />
        </tr>
      ))}
    </>
  );
}

function FileView({ file, view, startOpen }: { file: DiffFile; view: 'unified' | 'split'; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const status = file.status === 'modified' ? null : <span className={`cs-diff-status cs-st-${file.status}`}>{file.status}</span>;
  return (
    <div className="cs-diff-file" data-path={file.path}>
      <div className="cs-diff-file-head">
        <button type="button" className="cs-j-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Collapse the file' : 'Expand the file'}>
          {open ? '▾' : '▸'}
        </button>
        <span className="cs-diff-path">
          {file.oldPath ? (
            <>
              {file.oldPath} → {file.path}
            </>
          ) : (
            file.path
          )}
        </span>
        {status}
        <Counts f={file} />
        {file.editorUrl ? (
          <a className="cs-icon-btn cs-editor-link" href={file.editorUrl} title="Open in the editor">
            ↗
          </a>
        ) : null}
      </div>
      {open ? (
        file.binary ? (
          <div className="cs-out-empty">Binary file, or a change of file mode only.</div>
        ) : file.hunks.length === 0 ? (
          <div className="cs-out-empty">Renamed without changes.</div>
        ) : (
          <div className="cs-diff-scroll">
            <table className={`cs-diff-table cs-diff-${view}`}>
              {view === 'split' ? (
                <colgroup>
                  <col className="cs-col-ln" />
                  <col />
                  <col className="cs-col-ln" />
                  <col />
                </colgroup>
              ) : (
                <colgroup>
                  <col className="cs-col-ln" />
                  <col className="cs-col-ln" />
                  <col className="cs-col-sign" />
                  <col />
                </colgroup>
              )}
              <tbody>{file.hunks.map((h, i) => (view === 'split' ? <Split key={i} hunk={h} /> : <Unified key={i} hunk={h} />))}</tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}

export function DiffView({ block }: { block: DiffBlock }) {
  const [view, setView] = useState(block.view);
  const multi = block.files.length > 1;
  const totals = block.files.reduce((t, f) => ({ additions: t.additions + f.additions, deletions: t.deletions + f.deletions }), { additions: 0, deletions: 0 });
  const actions = (
    <span className="cs-viewswitch" role="tablist" aria-label="Diff layout">
      {(['unified', 'split'] as const).map((v) => (
        <button key={v} type="button" role="tab" aria-selected={v === view} className={v === view ? 'active' : ''} onClick={() => setView(v)}>
          {v === 'unified' ? 'Unified' : 'Split'}
        </button>
      ))}
    </span>
  );
  const jump = (path: string) => {
    document.querySelector(`[data-block-id="${CSS.escape(block.id)}"] [data-path="${CSS.escape(path)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  return (
    <Frame id={block.id} kind="diff" title={block.title ?? 'Changes'} actions={actions}>
      {multi ? (
        <div className="cs-diff-list" aria-label="Changed files">
          <div className="cs-diff-list-head">
            {block.files.length} files changed <Counts f={totals} />
          </div>
          <ul>
            {block.files.map((f) => (
              <li key={f.path}>
                <button type="button" className="cs-link-btn" onClick={() => jump(f.path)}>
                  {f.path}
                </button>
                <Counts f={f} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {block.files.map((f) => (
        <FileView key={f.path} file={f} view={view} startOpen={!multi || f.additions + f.deletions <= BIG_FILE} />
      ))}
    </Frame>
  );
}

registerBlockView('diff', (b) => (b.type === 'diff' ? <DiffView block={b} /> : null));
