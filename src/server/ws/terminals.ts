// Terminal sessions over the WebSocket (A-11, EL-TERM-1 … 3, SEC-5).
import type { IPty } from 'node-pty';
import type { ClientConnection, PresentSession } from '../present';
import { buildEnv, readEnvFile, secretValues } from '../runner/env';
import { Masker } from '../runner/masker';
import type { PtyLoad } from '../terminal/pty';

const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo);

export function attachTerminals(session: PresentSession, load: PtyLoad): void {
  const sessions = new Map<string, { pty: IPty; conn: ClientConnection }>();

  const end = (termId: string) => {
    const s = sessions.get(termId);
    if (!s) return;
    sessions.delete(termId);
    try {
      s.pty.kill();
    } catch {
      // gone
    }
  };

  session.on('term.open', (conn, msg) => {
    if (msg.type !== 'term.open') return;
    if (session.opts.locked) return conn.send({ type: 'error', code: 'refused', message: 'Terminals are off with --locked' });
    if (!load.available || !load.pty) return conn.send({ type: 'error', code: 'no-terminal', message: load.reason ?? 'Terminal is not available' });
    const spec = session.current.terminals.get(msg.blockId);
    if (!spec) return conn.send({ type: 'error', code: 'unknown-block', message: `No terminal block "${msg.blockId}" in the demo file` });
    if (sessions.has(msg.termId)) return;
    const { fm, doc } = session.current;
    const envFile = readEnvFile(doc.root, fm.envFile);
    // The shell sets its own colour support: no FORCE_COLOR (A-11).
    const env = buildEnv({ fm, root: doc.root, envFileVars: envFile.vars, forceColor: false });
    env.TERM = 'xterm-256color';
    env.COLORTERM = 'truecolor';
    const masker = new Masker(secretValues(fm, envFile.vars), fm.mask);
    let pty: IPty;
    try {
      pty = load.pty.spawn(spec.shell, [], {
        name: 'xterm-256color',
        cols: clamp(msg.cols, 2, 500),
        rows: clamp(msg.rows, 2, 200),
        cwd: spec.cwd,
        env: env as Record<string, string>,
      });
    } catch (e) {
      return conn.send({ type: 'error', code: 'term-start', message: `The shell did not start: ${(e as Error).message}` });
    }
    sessions.set(msg.termId, { pty, conn });
    // Masking is best effort in a terminal: chunks can split a secret (SEC-7).
    pty.onData((data) => conn.send({ type: 'term.data', termId: msg.termId, data: masker.mask(data) }));
    pty.onExit(({ exitCode }) => {
      if (sessions.get(msg.termId)?.pty === pty) sessions.delete(msg.termId);
      conn.send({ type: 'term.exit', termId: msg.termId, exitCode });
    });
    conn.send({ type: 'term.ready', termId: msg.termId });
    // The prefill goes to the prompt without a line end: the presenter presses Enter (EL-TERM-2).
    if (spec.prefill) setTimeout(() => sessions.has(msg.termId) && pty.write(spec.prefill.replace(/\n/g, ' ')), 150);
    // The session belongs to this connection (EL-TERM-3, A-11).
    conn.cleanups.push(() => end(msg.termId));
  });

  session.on('term.input', (conn, msg) => {
    if (msg.type !== 'term.input') return;
    const s = sessions.get(msg.termId);
    if (s && s.conn === conn) s.pty.write(msg.data);
  });

  session.on('term.resize', (conn, msg) => {
    if (msg.type !== 'term.resize') return;
    const s = sessions.get(msg.termId);
    if (s && s.conn === conn) {
      try {
        s.pty.resize(clamp(msg.cols, 2, 500), clamp(msg.rows, 2, 200));
      } catch {
        // the shell ended
      }
    }
  });

  session.on('term.close', (conn, msg) => {
    if (msg.type !== 'term.close') return;
    const s = sessions.get(msg.termId);
    if (s && s.conn === conn) end(msg.termId);
  });
}
