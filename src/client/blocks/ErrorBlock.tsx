import type { ErrorBlock } from '../../shared/model';
import { Frame } from './Frame';

export function ErrorBlockView({ block }: { block: ErrorBlock }) {
  return (
    <Frame id={block.id} kind="error" title={<span>Error in the {block.original} block on line {block.line}</span>}>
      <div className="cs-error-list" role="alert">
        {block.diagnostics.map((d, i) => (
          <div key={i} className={`cs-diag cs-diag-${d.severity}`}>
            <div>
              <span className="cs-diag-pos">
                {d.line}:{d.column}
              </span>{' '}
              {d.message} <span className="cs-muted">[{d.rule}]</span>
            </div>
            {d.hint ? <div className="cs-diag-hint">{d.hint}</div> : null}
          </div>
        ))}
      </div>
      <pre className="cs-source">{block.source}</pre>
    </Frame>
  );
}
