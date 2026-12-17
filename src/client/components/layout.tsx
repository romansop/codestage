// Layout components: Columns, Col, Tabs, Tab, Step, Callout (EL-COL-1, EL-TABS-1, EL-STEP-1, EL-CALL-1).
import { Children, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { useSlide } from '../render/context';

export function Columns({ widths, children }: { widths?: string; children?: ReactNode }) {
  const cols = Children.toArray(children).filter(isValidElement);
  const parts = widths?.split(':').map((w) => Number(w.trim()));
  const template =
    parts && parts.length === cols.length && parts.every((n) => n > 0)
      ? parts.map((n) => `minmax(0, ${n}fr)`).join(' ')
      : `repeat(${Math.max(cols.length, 1)}, minmax(0, 1fr))`;
  return (
    <div className="cs-columns" style={{ gridTemplateColumns: template }}>
      {cols}
    </div>
  );
}

export function Col({ children }: { children?: ReactNode }) {
  return <div className="cs-col">{children}</div>;
}

export function Tabs({ children }: { children?: ReactNode }) {
  const tabs = Children.toArray(children).filter(
    (c): c is ReactElement<{ label?: string; children?: ReactNode }> => isValidElement(c) && typeof (c.props as { label?: unknown }).label === 'string',
  );
  const [active, setActive] = useState(0);
  const current = Math.min(active, Math.max(0, tabs.length - 1));
  return (
    <div className="cs-tabs">
      <div className="cs-tabbar" role="tablist">
        {tabs.map((t, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === current}
            className={i === current ? 'active' : ''}
            onClick={() => setActive(i)}
          >
            {t.props.label}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div key={i} role="tabpanel" className="cs-tabpanel" hidden={i !== current}>
          {t.props.children}
        </div>
      ))}
    </div>
  );
}

export function Tab({ children }: { label?: string; children?: ReactNode }) {
  return <>{children}</>;
}

export function Step({ index, children }: { index?: number; children?: ReactNode }) {
  const { step, mode } = useSlide();
  const visible = mode !== 'slide' || (index ?? 0) <= step;
  return (
    <div className={`cs-step${visible ? '' : ' cs-step-hidden'}`} data-step={index} aria-hidden={!visible}>
      {children}
    </div>
  );
}

const ICONS: Record<string, string> = { info: 'ℹ', success: '✓', warning: '⚠', danger: '⛔' };

export function Callout({ type, title, children }: { type?: string; title?: string; children?: ReactNode }) {
  const t = type && type in ICONS ? type : 'info';
  return (
    <aside className={`cs-callout cs-callout-${t}`} role="note">
      <span className="cs-callout-icon" aria-hidden>
        {ICONS[t]}
      </span>
      <div className="cs-callout-body">
        {title ? <div className="cs-callout-title">{title}</div> : null}
        {children}
      </div>
    </aside>
  );
}

export function Invalid({ name, children }: { name?: string; children?: ReactNode }) {
  return (
    <span className="cs-invalid" title={`Unknown element <${name}>`}>
      <code>&lt;{name}&gt;</code>
      {children}
    </span>
  );
}
