// Ref: inline chip; a click opens an overlay with the code (EL-REF-1, EL-REF-2).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../app/store';
import { CodeLines } from '../blocks/CodeLines';

export function RefChip({ id }: { id?: string }) {
  const block = useStore((s) => (id ? s.doc?.blocks[id] : undefined));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  if (!block) return <span className="cs-ref cs-ref-broken">?</span>;
  if (block.type === 'error') {
    return (
      <span className="cs-ref cs-ref-broken" title={block.diagnostics.map((d) => d.message).join('\n')}>
        ⚠ {block.source.replace(/^.*file="([^"]*)".*$/s, '$1')}
      </span>
    );
  }
  if (block.type !== 'ref') return null;
  const where = block.startLine === block.endLine ? `${block.startLine}` : `${block.startLine}–${block.endLine}`;
  return (
    <>
      <button type="button" className="cs-ref" onClick={() => setOpen(true)} title={`${block.file}:${where}`} data-ref-id={block.id}>
        <span className="cs-ref-icon" aria-hidden>
          ⌖
        </span>
        {block.label}
      </button>
      {open
        ? createPortal(
            <div className="cs-overlay" onClick={() => setOpen(false)} role="dialog" aria-label={`Code of ${block.label}`}>
              <div className="cs-overlay-panel cs-ref-panel" onClick={(e) => e.stopPropagation()}>
                <header className="cs-frame-head">
                  <span className="cs-frame-title">
                    <span className="cs-path">{block.file}</span> <span className="cs-muted">lines {where}</span>
                    {block.symbol ? <span className="cs-badge">{block.symbol}</span> : null}
                  </span>
                  <span className="cs-frame-actions">
                    <a className="cs-btn" href={block.editorUrl}>
                      Open in editor
                    </a>
                    <button type="button" className="cs-icon-btn" onClick={() => setOpen(false)} title="Close (Esc)">
                      ✕
                    </button>
                  </span>
                </header>
                <div className="cs-frame-body">
                  <CodeLines lines={block.lines} />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
