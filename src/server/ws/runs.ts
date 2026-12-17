// WebSocket run messages (A-9, A-10, SEC-4, RUN-11, RUN-13).
import type { RunExit } from '../../shared/protocol';
import type { ClientConnection, PresentSession } from '../present';
import type { RunSpec } from '../resolvers/context';
import { buildEnv, readEnvFile, secretValues } from '../runner/env';
import { Masker } from '../runner/masker';
import { type Run, type RunResult, startRun } from '../runner/runner';

export interface FinishedRun {
  spec: RunSpec;
  command: string;
  /** The command is the one in the demo file (REH-2). */
  unchanged: boolean;
  result: RunResult;
  chunks: { t: number; s: 'o' | 'e'; d: string }[];
}

type FinishHook = (run: FinishedRun) => Promise<boolean> | boolean;
const finishHooks = new WeakMap<PresentSession, FinishHook[]>();

/** The recording writer registers here. A hook returns true when it saved a recording. */
export function onRunFinished(session: PresentSession, hook: FinishHook): void {
  const list = finishHooks.get(session) ?? [];
  list.push(hook);
  finishHooks.set(session, list);
}

export function masker(session: PresentSession): { masker: Masker; envVars: Record<string, string>; error?: string } {
  const { fm, doc } = session.current;
  const env = readEnvFile(doc.root, fm.envFile);
  return { masker: new Masker(secretValues(fm, env.vars), fm.mask), envVars: env.vars, error: env.error };
}

export function attachRuns(session: PresentSession): void {
  const active = new Map<string, { run: Run; runId: string }>(); // by block ID
  const byRunId = new Map<string, Run>();

  session.on('run.start', async (conn: ClientConnection, msg) => {
    if (msg.type !== 'run.start') return;
    const spec = session.current.runs.get(msg.blockId);
    if (!spec) return conn.send({ type: 'run.error', runId: msg.runId, message: `No run block "${msg.blockId}" in the demo file` });
    let command = spec.command;
    if (msg.command !== undefined && msg.command !== spec.command) {
      // A command from the browser only for an editable block, never with --locked (SEC-4, SEC-5).
      if (!spec.editable || session.opts.locked) {
        return conn.send({ type: 'error', code: 'refused', message: 'This block is not editable; the server runs only the command of the demo file' });
      }
      command = msg.command;
    }
    if (active.has(spec.blockId)) {
      return conn.send({ type: 'run.error', runId: msg.runId, message: 'This block has a run already. Stop it first.' });
    }
    const { masker: m, envVars, error } = masker(session);
    if (error) return conn.send({ type: 'run.error', runId: msg.runId, message: error });
    const { fm, doc } = session.current;
    const env = buildEnv({ fm, root: doc.root, envFileVars: envVars });
    const chunks: FinishedRun['chunks'] = [];
    const run = startRun(
      { command, cwd: spec.cwd, shell: fm.shell, env, timeoutSec: spec.timeoutSec, masker: m },
      {
        onStart: (startedAt) => conn.send({ type: 'run.started', runId: msg.runId, startedAt }),
        onOutput: (stream, data, seq, t) => {
          chunks.push({ t, s: stream === 'stdout' ? 'o' : 'e', d: data });
          conn.send({ type: 'run.output', runId: msg.runId, stream, seq, data });
        },
      },
    );
    active.set(spec.blockId, { run, runId: msg.runId });
    byRunId.set(msg.runId, run);
    const cleanup = () => run.stop();
    conn.cleanups.push(cleanup);
    const result = await run.done;
    active.delete(spec.blockId);
    byRunId.delete(msg.runId);
    const i = conn.cleanups.indexOf(cleanup);
    if (i >= 0) conn.cleanups.splice(i, 1);
    if (result.error) return conn.send({ type: 'run.error', runId: msg.runId, message: result.error });
    let recorded = false;
    for (const hook of finishHooks.get(session) ?? []) {
      try {
        recorded = (await hook({ spec, command, unchanged: command === spec.command, result, chunks })) || recorded;
      } catch {
        // A failed write of a recording must not break the run.
      }
    }
    const exit: RunExit = {
      runId: msg.runId,
      exitCode: result.exitCode,
      signal: result.signal,
      durationMs: result.durationMs,
      timedOut: result.timedOut,
      truncated: result.truncated,
      recorded,
    };
    conn.send({ type: 'run.exit', ...exit });
  });

  session.on('run.stop', (_conn, msg) => {
    if (msg.type !== 'run.stop') return;
    byRunId.get(msg.runId)?.stop();
  });
}
