// terminal block (EL-TERM-1 … 5, A-11). xterm.js loads on first use. Sessions live outside the
// slide components: a hidden holder keeps the DOM node of each terminal while its slide is not shown.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { Terminal as XTerm } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';
import type { TerminalBlock } from '../../shared/model';
import type { ServerMessage } from '../../shared/protocol';
import { onServerMessage, send } from '../app/connection';
import { getState, subscribe, useStore } from '../app/store';
import { CodeLines } from './CodeLines';
import { Frame } from './Frame';
import { registerBlockView } from './BlockHost';

type Status = 'starting' | 'ready' | 'exited' | 'error';

interface Session {
  blockId: string;
  termId: string;
  term: XTerm;
  fit: FitAddon;
  node: HTMLDivElement;
  status: Status;
  message?: string;
}

const sessions = new Map<string, Session>(); // by block ID
const byTermId = new Map<string, Session>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  for (const l of listeners) l();
};

function useSessionVersion(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
}

let holder: HTMLDivElement | null = null;
function hiddenHolder(): HTMLDivElement {
  if (!holder) {
    holder = document.createElement('div');
    holder.className = 'cs-term-holder';
    holder.setAttribute('aria-hidden', 'true');
    document.body.appendChild(holder);
  }
  return holder;
}

const LIGHT = { background: '#ffffff', foreground: '#1f2328', cursor: '#1f2328', selectionBackground: '#b6e3ff' };
const DARK = { background: '#0d1117', foreground: '#e6edf3', cursor: '#e6edf3', selectionBackground: '#264f78' };
const BASE_FONT = 14;

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `t${Date.now()}${Math.random()}`;
}

function open(s: Session): void {
  byTermId.delete(s.termId);
  s.termId = newId();
  byTermId.set(s.termId, s);
  s.status = 'starting';
  s.message = undefined;
  changed();
  send({ type: 'term.open', termId: s.termId, blockId: s.blockId, cols: s.term.cols, rows: s.term.rows });
}

async function create(block: TerminalBlock): Promise<Session> {
  const [{ Terminal }, { FitAddon }] = await Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit'), import('@xterm/xterm/css/xterm.css')]);
  const st = getState();
  const term = new Terminal({
    fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace',
    fontSize: Math.round(BASE_FONT * st.fontScale),
    rows: block.rows,
    cursorBlink: true,
    scrollback: 5000,
    theme: st.theme === 'dark' ? DARK : LIGHT,
    allowProposedApi: false,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  const node = document.createElement('div');
  node.className = 'cs-term-node';
  node.dataset.takesKeys = 'true';
  hiddenHolder().appendChild(node);
  term.open(node);
  // Ctrl+Alt+arrows always navigate (UI-14): the terminal does not take them.
  term.attachCustomKeyEventHandler((e) => !(e.ctrlKey && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')));
  const s: Session = { blockId: block.id, termId: '', term, fit, node, status: 'starting' };
  term.onData((data) => {
    if (s.status === 'ready') send({ type: 'term.input', termId: s.termId, data });
  });
  term.onResize(({ cols, rows }) => {
    if (s.status === 'ready' || s.status === 'starting') send({ type: 'term.resize', termId: s.termId, cols, rows });
  });
  sessions.set(block.id, s);
  return s;
}

function handle(msg: ServerMessage): void {
  switch (msg.type) {
    case 'term.ready': {
      const s = byTermId.get(msg.termId);
      if (s) {
        s.status = 'ready';
        changed();
      }
      break;
    }
    case 'term.data':
      byTermId.get(msg.termId)?.term.write(msg.data);
      break;
    case 'term.exit': {
      const s = byTermId.get(msg.termId);
      if (s) {
        s.status = 'exited';
        s.message = `The shell ended with exit code ${msg.exitCode}.`;
        changed();
      }
      break;
    }
    case 'error': {
      // An error for a terminal arrives while a session starts.
      if (!['refused', 'no-terminal', 'unknown-block', 'term-start'].includes(msg.code)) break;
      for (const s of sessions.values()) {
        if (s.status === 'starting') {
          s.status = 'error';
          s.message = msg.message;
        }
      }
      changed();
      break;
    }
  }
}

let installed = false;
function install(): void {
  if (installed) return;
  installed = true;
  onServerMessage(handle);
  // The server ends the sessions of a closed connection (A-11).
  let last = getState().connection;
  subscribe(() => {
    const st = getState();
    if (st.connection !== last) {
      last = st.connection;
      if (st.connection === 'disconnected') {
        for (const s of sessions.values()) {
          if (s.status === 'ready' || s.status === 'starting') {
            s.status = 'exited';
            s.message = 'The connection to the server closed, and the shell ended with it.';
          }
        }
        changed();
      }
    }
    // Theme and font scale follow the page (EL-TERM-4, UI-11).
    for (const s of sessions.values()) {
      const theme = st.theme === 'dark' ? DARK : LIGHT;
      if (s.term.options.theme?.background !== theme.background) s.term.options.theme = theme;
      const size = Math.round(BASE_FONT * st.fontScale);
      if (s.term.options.fontSize !== size) {
        s.term.options.fontSize = size;
        try {
          s.fit.fit();
        } catch {
          // not visible
        }
      }
    }
  });
}

function Live({ block }: { block: TerminalBlock }) {
  const host = useRef<HTMLDivElement>(null);
  useSessionVersion();
  const connected = useStore((s) => s.connection === 'connected');
  const s = sessions.get(block.id);

  useEffect(() => {
    install();
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    let attached: Session | null = null;
    const attach = (sess: Session) => {
      if (cancelled || !host.current) return;
      attached = sess;
      host.current.appendChild(sess.node);
      const doFit = () => {
        try {
          sess.fit.fit();
        } catch {
          // hidden
        }
      };
      doFit();
      ro = new ResizeObserver(doFit);
      ro.observe(host.current);
      // The shell starts when the slide is shown for the first time (EL-TERM-2).
      if (!sess.termId && getState().connection === 'connected') open(sess);
      changed();
    };
    const existing = sessions.get(block.id);
    if (existing) attach(existing);
    else void create(block).then(attach);
    return () => {
      cancelled = true;
      ro?.disconnect();
      // Keep the session: move its node to the hidden holder (EL-TERM-3).
      if (attached) hiddenHolder().appendChild(attached.node);
    };
  }, [block]);

  // A session that waited for the connection starts when the connection opens.
  useEffect(() => {
    if (connected && s && !s.termId) open(s);
  }, [connected, s]);

  const restart = () => {
    if (!s) return;
    if (s.status === 'ready' || s.status === 'starting') send({ type: 'term.close', termId: s.termId });
    s.term.reset();
    open(s);
  };

  const status = s?.status ?? 'starting';
  const actions = (
    <>
      <span className={`cs-run-status cs-term-${status}`} data-testid="term-status" data-status={status}>
        <span className="cs-run-dot" aria-hidden />
        {status === 'ready' ? 'Shell running' : status === 'starting' ? 'Starting' : status === 'exited' ? 'Ended' : 'Not started'}
      </span>
      <button type="button" className="cs-btn" onClick={restart} disabled={!connected || !s} title="End the session and start a new shell" data-testid="term-restart">
        ↻ Restart
      </button>
    </>
  );
  return (
    <Frame id={block.id} kind="terminal" title={block.title ?? `Terminal · ${block.cwd}`} actions={actions}>
      {s?.message ? (
        <div className={status === 'error' ? 'cs-run-error' : 'cs-term-note'} role="status">
          {s.message}
        </div>
      ) : null}
      <div className="cs-term-host" ref={host} style={{ height: `calc(${block.rows} * 1.2em + 16px)` }} />
    </Frame>
  );
}

function Unavailable({ block, reason }: { block: TerminalBlock; reason: string }) {
  return (
    <Frame id={block.id} kind="terminal" title={block.title ?? 'Terminal'}>
      <div className="cs-term-off" role="note" data-testid="term-unavailable">
        <strong>Terminal is not available on this machine.</strong>
        {reason && reason !== 'Terminal is not available on this machine' ? <span className="cs-muted"> {reason.replace(/^Terminal is not available on this machine:?\s*/, '')}</span> : null}
      </div>
      {block.prefill ? <CodeLines lines={block.prefillLines} numbers={false} /> : null}
    </Frame>
  );
}

export function TerminalView({ block }: { block: TerminalBlock }) {
  const caps = useStore((s) => s.doc?.capabilities);
  // Without node-pty, or with --locked: the message and the body as a snippet (EL-TERM-5, SEC-5).
  if (!caps?.terminal) return <Unavailable block={block} reason={caps?.terminalReason ?? ''} />;
  return <Live block={block} />;
}

registerBlockView('terminal', (b) => (b.type === 'terminal' ? <TerminalView block={b} /> : null));
