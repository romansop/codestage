// run and output blocks (EL-RUN-*, EL-OUT-*, RUN-6, RUN-7, RUN-13).
import { useEffect, useRef, useState } from 'react';
import type { OutputBlock, RunBlock } from '../../shared/model';
import { getState, setState, useStore, type RunState } from '../app/store';
import { registerShortcut } from '../app/keyboard';
import { commandOf, showRecordingOf, startRun, stopRun } from '../app/runs';
import { CopyButton } from '../components/CopyButton';
import { OutputViewer } from '../output/OutputViewer';
import { CodeLines } from './CodeLines';
import { Frame } from './Frame';
import { registerBlockView } from './BlockHost';

function seconds(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`;
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  return <>{seconds(Math.max(0, now - since))}</>;
}

const STATUS_TEXT: Record<RunState['status'], string> = {
  starting: 'Starting',
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  timedout: 'Timed out',
  stopped: 'Stopped',
  error: 'Not started',
};

function Status({ run, expect }: { run: RunState; expect: number }) {
  const live = run.status === 'running' || run.status === 'starting';
  return (
    <span className={`cs-run-status cs-st-${run.status}`} data-testid="run-status" data-status={run.status} role="status">
      <span className="cs-run-dot" aria-hidden />
      {STATUS_TEXT[run.status]}
      {live ? (
        <>
          {' · '}
          <Elapsed since={run.startedAt} />
        </>
      ) : null}
      {!live && run.status !== 'error' ? (
        <>
          {run.exitCode !== undefined && run.exitCode !== null ? ` · exit ${run.exitCode}` : run.signal ? ` · ${run.signal}` : ''}
          {run.status === 'failed' && expect !== 0 ? ` (expected ${expect})` : ''}
          {run.durationMs !== undefined ? ` · ${seconds(run.durationMs)}` : ''}
        </>
      ) : null}
    </span>
  );
}

function CommandEditor({ block }: { block: RunBlock }) {
  const value = useStore((s) => s.edits[block.id] ?? block.command);
  const ref = useRef<HTMLTextAreaElement>(null);
  const changed = value !== block.command;
  const rows = Math.min(8, value.split('\n').length);
  return (
    <div className="cs-run-edit">
      <span className="cs-prompt" aria-hidden>
        $
      </span>
      <textarea
        ref={ref}
        className="cs-run-input"
        aria-label="Command"
        spellCheck={false}
        rows={rows}
        value={value}
        onChange={(e) => setState((s) => ({ edits: { ...s.edits, [block.id]: e.target.value } }))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            startRun(block);
          }
        }}
      />
      {changed ? (
        <button
          type="button"
          className="cs-btn"
          title="Restore the command of the demo file"
          onClick={() =>
            setState((s) => {
              const edits = { ...s.edits };
              delete edits[block.id];
              return { edits };
            })
          }
        >
          Reset
        </button>
      ) : null}
    </div>
  );
}

function when(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
}

export function RunView({ block }: { block: RunBlock }) {
  const run = useStore((s) => s.runs[block.id]);
  const connected = useStore((s) => s.connection === 'connected');
  const live = run?.status === 'running' || run?.status === 'starting';
  const failed = run && !run.recording && (run.status === 'failed' || run.status === 'timedout' || run.status === 'error');
  const actions = (
    <>
      {run && !run.recording ? <Status run={run} expect={block.expect} /> : null}
      {block.recording && !run && !live ? (
        <button type="button" className="cs-btn" onClick={() => void showRecordingOf(block)} title="Show the output of the last good run" data-testid="show-recording">
          Show recording
        </button>
      ) : null}
      {live ? (
        <button type="button" className="cs-btn cs-stop" onClick={() => stopRun(block.id)} data-testid="stop">
          ■ Stop
        </button>
      ) : (
        <button
          type="button"
          className="cs-btn cs-run"
          onClick={() => startRun(block)}
          disabled={!connected}
          title={connected ? 'Run (r)' : 'Not connected to the server'}
          data-testid="run"
        >
          ▶ {run ? 'Run again' : 'Run'}
        </button>
      )}
    </>
  );
  return (
    <Frame id={block.id} kind="run" title={block.title ?? (block.cwd !== '.' ? `in ${block.cwd}` : 'Command')} actions={actions}>
      <div className="cs-run-command">
        {block.editable ? (
          <CommandEditor block={block} />
        ) : (
          <div className="cs-run-fixed">
            <span className="cs-prompt" aria-hidden>
              $
            </span>
            <pre className="cs-code">
              <CodeLines lines={block.commandLines} numbers={false} />
            </pre>
            <CopyButton text={() => commandOf(block)} label="Copy the command" />
          </div>
        )}
      </div>
      {run?.error ? (
        <div className="cs-run-error" role="alert">
          {run.error}
        </div>
      ) : null}
      {failed && block.recording ? (
        <div className="cs-rec-offer" role="alert" data-testid="recording-banner">
          <span>
            This run {run.status === 'timedout' ? 'timed out' : 'failed'}. A recording of a good run from {when(block.recording.recordedAt)} exists.
          </span>
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => void showRecordingOf(block)} data-testid="show-recording">
            Show recording
          </button>
        </div>
      ) : null}
      {run?.recording ? (
        <div className="cs-rec-label" data-testid="recorded-label">
          <strong>Recorded</strong> {when(run.recording.recordedAt)} · not live · exit {run.exitCode}
          {run.durationMs !== undefined ? ` · ${seconds(run.durationMs)}` : ''}
        </div>
      ) : null}
      {run && run.status !== 'error' ? <OutputViewer key={run.runId} chunks={run.chunks} live={live} view={block.view} truncated={run.truncated} /> : null}
    </Frame>
  );
}

export function OutputView({ block }: { block: OutputBlock }) {
  return (
    <Frame id={block.id} kind="output" title={block.title ?? 'Output'}>
      <OutputViewer chunks={[{ stream: 'stdout', data: block.text }]} live={false} view={block.view} />
    </Frame>
  );
}

registerBlockView('run', (b) => (b.type === 'run' ? <RunView block={b} /> : null));
registerBlockView('output', (b) => (b.type === 'output' ? <OutputView block={b} /> : null));

// r: run the first visible run block of the slide that has no output yet (section 10.1).
registerShortcut('r', () => {
  const s = getState();
  const nodes = document.querySelectorAll<HTMLElement>('.cs-slide [data-block-type="run"]');
  for (const n of nodes) {
    if (n.closest('.cs-step-hidden')) continue;
    const id = n.dataset.blockId;
    const block = id ? s.doc?.blocks[id] : undefined;
    if (block?.type === 'run' && !s.runs[block.id]) {
      startRun(block);
      return;
    }
  }
});
