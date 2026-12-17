// Recordings and setup in present mode (REH-2, REH-5, REH-8).
import type { PresentSession } from '../present';
import { makeRecording, passed } from '../recordings/record';
import { RecordingStore } from '../recordings/store';
import { runSetup } from '../runner/setup';
import { onRunFinished } from './runs';

export function attachRecordings(session: PresentSession): void {
  const store = new RecordingStore(session.file);
  session.lookupRecording = (key) => store.info(key);
  session.loadRecording = (key) => store.load(key);

  // A live run of the unchanged command with the expected exit code becomes the recording (REH-2).
  onRunFinished(session, async (run) => {
    if (!run.unchanged || !passed(run.spec, run.result)) return false;
    store.save(makeRecording(run.spec, run.result, run.chunks, 'live', session.current.doc.root));
    // The block shows the new recording date after the next build.
    void session.reload();
    return true;
  });

  let setupRunning = false;
  session.on('setup.start', async (conn, msg) => {
    if (msg.type !== 'setup.start') return;
    // The commands come from the demo file, as fixed commands do: --locked does not turn them off (SEC-5).
    if (setupRunning) return conn.send({ type: 'run.error', runId: msg.runId, message: 'The setup commands run already' });
    setupRunning = true;
    const started = Date.now();
    try {
      conn.send({ type: 'run.started', runId: msg.runId, startedAt: started });
      const result = await runSetup(session.current, {
        onOutput: (command, stream, data, seq) => conn.send({ type: 'setup.output', runId: msg.runId, stream, seq, data, command }),
      });
      const last = result.results[result.results.length - 1]?.result;
      conn.send({
        type: 'setup.exit',
        runId: msg.runId,
        ok: result.ok,
        exitCode: last?.exitCode ?? (result.ok ? 0 : null),
        signal: last?.signal ?? null,
        durationMs: Date.now() - started,
        timedOut: last?.timedOut ?? false,
        truncated: false,
        recorded: false,
        ...(result.error ? { error: result.error } : {}),
      });
    } finally {
      setupRunning = false;
    }
  });
}
