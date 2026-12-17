// Error overlay (UI-13): diagnostics with line numbers; the last valid slides stay visible below.
import type { Diagnostic } from '../../shared/model';
import { getState, setState, useStore } from './store';

export function DiagnosticList({ items }: { items: Diagnostic[] }) {
  return (
    <ul className="cs-diag-list">
      {items.map((d, i) => (
        <li key={i} className={`cs-diag cs-diag-${d.severity}`}>
          <div>
            <span className="cs-diag-pos">
              line {d.line}:{d.column}
            </span>{' '}
            <span className="cs-diag-sev">{d.severity}</span> {d.message}{' '}
            <span className="cs-muted">[{d.rule}]</span>
          </div>
          {d.hint ? <div className="cs-diag-hint">{d.hint}</div> : null}
        </li>
      ))}
    </ul>
  );
}

export function DiagnosticsOverlay() {
  const doc = useStore((s) => s.doc);
  if (!doc) return null;
  const errors = doc.diagnostics.filter((d) => d.severity === 'error');
  const warnings = doc.diagnostics.filter((d) => d.severity === 'warning');
  const close = () => setState({ overlay: null, diagnosticsDismissed: getState().doc?.revision ?? 0 });
  return (
    <div className="cs-overlay" role="dialog" aria-label="Problems in the demo file" onClick={close}>
      <div className="cs-overlay-panel cs-diag-panel" onClick={(e) => e.stopPropagation()}>
        <header className="cs-frame-head">
          <span className="cs-frame-title">
            {errors.length} error{errors.length === 1 ? '' : 's'}, {warnings.length} warning{warnings.length === 1 ? '' : 's'} in{' '}
            <span className="cs-path">{doc.file}</span>
          </span>
          <button type="button" className="cs-icon-btn" onClick={close} title="Close (Esc)">
            ✕
          </button>
        </header>
        <div className="cs-frame-body">
          {doc.stale ? (
            <p className="cs-stale-note">
              The file has a syntax error. The page shows the last valid version until you correct it.
            </p>
          ) : null}
          <DiagnosticList items={[...errors, ...warnings]} />
        </div>
      </div>
    </div>
  );
}
