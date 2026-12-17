// Reset control: runs the setup commands of the front matter again (REH-8).
import { useState } from 'react';
import { startSetup } from './runs';
import { useStore } from './store';
import { TextView } from '../output/TextView';

export function SetupControl() {
  const has = useStore((s) => !!s.doc?.capabilities.setup);
  const setup = useStore((s) => s.setup);
  const connected = useStore((s) => s.connection === 'connected');
  const [open, setOpen] = useState(false);
  if (!has) return null;
  const live = setup?.status === 'running' || setup?.status === 'starting';
  const label = !setup ? '' : live ? 'Setup running…' : setup.status === 'passed' ? 'Setup done' : `Setup failed${setup.error ? `: ${setup.error}` : ''}`;
  return (
    <span className="cs-setup">
      {setup ? (
        <button type="button" className={`cs-badge-btn ${setup.status === 'passed' || live ? '' : 'cs-has-errors'}`} onClick={() => setOpen(!open)} data-testid="setup-status" title="Show the output of the setup commands">
          {label}
        </button>
      ) : null}
      <button
        type="button"
        className="cs-btn"
        disabled={live || !connected}
        onClick={() => {
          setOpen(false);
          startSetup();
        }}
        title="Run the setup commands of the demo file again"
        data-testid="setup-reset"
      >
        ↺ Reset
      </button>
      {open && setup ? (
        <div className="cs-setup-out">
          <TextView chunks={setup.chunks} live={live} />
        </div>
      ) : null}
    </span>
  );
}
