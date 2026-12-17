// The frame of each block: header with title and controls (UI-8).
import type { ReactNode } from 'react';
import { getState, setState, useStore } from '../app/store';

export function Frame({
  id,
  title,
  kind,
  actions,
  children,
  className,
}: {
  id: string;
  title?: ReactNode;
  kind: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const full = useStore((s) => s.fullscreen === id);
  const toggle = () => setState({ fullscreen: getState().fullscreen === id ? null : id });
  return (
    <section
      className={`cs-frame cs-frame-${kind}${full ? ' cs-fullscreen' : ''}${className ? ` ${className}` : ''}`}
      data-block-id={id}
      data-block-type={kind}
    >
      <header className="cs-frame-head">
        <span className="cs-frame-title">{title}</span>
        <span className="cs-frame-actions">
          {actions}
          <button type="button" className="cs-icon-btn" title={full ? 'Restore (Esc)' : 'Full screen (f)'} onClick={toggle}>
            {full ? '⤡' : '⤢'}
          </button>
        </span>
      </header>
      <div className="cs-frame-body">{children}</div>
    </section>
  );
}
