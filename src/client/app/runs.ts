// Run state in the browser (RUN-6, RUN-10). Output is buffered and applied once per frame.
import type { RunBlock } from '../../shared/model';
import type { ServerMessage } from '../../shared/protocol';
import { onServerMessage, send } from './connection';
import { getState, setState, type OutputChunk, type RunState } from './store';

const runToBlock = new Map<string, string>();
const stopRequested = new Set<string>();
const buffers = new Map<string, OutputChunk[]>();
let frame = 0;
let lastStartRunId: string | null = null;

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `r${Date.now()}${Math.random()}`;
}

export function commandOf(block: RunBlock): string {
  return block.editable ? (getState().edits[block.id] ?? block.command) : block.command;
}

/** Starts a run. Only a click or a key press of the presenter calls this (RUN-13). */
export function startRun(block: RunBlock): void {
  const existing = getState().runs[block.id];
  if (existing && (existing.status === 'running' || existing.status === 'starting')) return;
  const runId = newId();
  const command = commandOf(block);
  runToBlock.set(runId, block.id);
  lastStartRunId = runId;
  const state: RunState = { runId, blockId: block.id, command, status: 'starting', startedAt: Date.now(), chunks: [], bytes: 0 };
  setState((s) => ({ runs: { ...s.runs, [block.id]: state } }));
  send({ type: 'run.start', runId, blockId: block.id, ...(block.editable && command !== block.command ? { command } : {}) });
}

export function stopRun(blockId: string): void {
  const r = getState().runs[blockId];
  if (!r) return;
  stopRequested.add(r.runId);
  send({ type: 'run.stop', runId: r.runId });
}

/** Fetches the recording of a block and shows it in place of a live run (REH-5). */
export async function showRecordingOf(block: RunBlock): Promise<void> {
  if (!block.recording) return;
  const res = await fetch(`/api/recordings/${encodeURIComponent(block.recording.key)}`, { headers: { accept: 'application/json' } });
  if (!res.ok) {
    setState((s) => ({
      runs: {
        ...s.runs,
        [block.id]: { runId: `recording-${block.id}`, blockId: block.id, command: block.command, status: 'error', startedAt: Date.now(), chunks: [], bytes: 0, error: 'The recording is not available any more. Run rehearse again.' },
      },
    }));
    return;
  }
  showRecording(block.id, (await res.json()) as Parameters<typeof showRecording>[1], block.expect);
}

/** Shows recorded output instead of a live run (REH-5, REH-6). */
export function showRecording(blockId: string, rec: { command: string; recordedAt: string; exitCode: number; durationMs: number; chunks: { s: 'o' | 'e'; d: string }[] }, expect: number): void {
  const chunks: OutputChunk[] = rec.chunks.map((c) => ({ stream: c.s === 'o' ? 'stdout' : 'stderr', data: c.d }));
  const state: RunState = {
    runId: `recording-${blockId}`,
    blockId,
    command: rec.command,
    status: rec.exitCode === expect ? 'passed' : 'failed',
    startedAt: Date.parse(rec.recordedAt),
    exitCode: rec.exitCode,
    durationMs: rec.durationMs,
    chunks,
    bytes: chunks.reduce((n, c) => n + c.data.length, 0),
    recording: { recordedAt: rec.recordedAt },
  };
  setState((s) => ({ runs: { ...s.runs, [blockId]: state } }));
}

function update(runId: string, fn: (r: RunState) => Partial<RunState>): void {
  const blockId = runToBlock.get(runId);
  if (!blockId) return;
  setState((s) => {
    const r = s.runs[blockId];
    if (!r || r.runId !== runId) return {};
    return { runs: { ...s.runs, [blockId]: { ...r, ...fn(r) } } };
  });
}

function flushOutput(): void {
  frame = 0;
  for (const [runId, chunks] of buffers) {
    update(runId, (r) => {
      const all = r.chunks.slice();
      let bytes = r.bytes;
      for (const c of chunks) {
        bytes += c.data.length;
        const last = all[all.length - 1];
        // Join chunks of the same stream to keep the list short.
        if (last && last.stream === c.stream && last.data.length < 65536) all[all.length - 1] = { stream: c.stream, data: last.data + c.data };
        else all.push(c);
      }
      return { chunks: all, bytes };
    });
  }
  buffers.clear();
}

function handle(msg: ServerMessage): void {
  if (handleSetup(msg)) return;
  switch (msg.type) {
    case 'run.started':
      update(msg.runId, () => ({ status: 'running', startedAt: msg.startedAt }));
      break;
    case 'run.output': {
      const list = buffers.get(msg.runId) ?? [];
      list.push({ stream: msg.stream, data: msg.data });
      buffers.set(msg.runId, list);
      frame ||= requestAnimationFrame(flushOutput);
      break;
    }
    case 'run.exit': {
      flushOutput();
      const blockId = runToBlock.get(msg.runId);
      const block = blockId ? getState().doc?.blocks[blockId] : undefined;
      const expect = block?.type === 'run' ? block.expect : 0;
      const stopped = stopRequested.delete(msg.runId);
      update(msg.runId, () => ({
        status: msg.timedOut ? 'timedout' : stopped ? 'stopped' : msg.exitCode === expect ? 'passed' : 'failed',
        exitCode: msg.exitCode,
        signal: msg.signal,
        durationMs: msg.durationMs,
        endedAt: Date.now(),
        truncated: msg.truncated,
        recorded: msg.recorded,
      }));
      break;
    }
    case 'run.error':
      update(msg.runId, () => ({ status: 'error', error: msg.message, endedAt: Date.now() }));
      break;
    case 'error':
      if (msg.code === 'refused' && lastStartRunId) update(lastStartRunId, () => ({ status: 'error', error: msg.message }));
      break;
  }
}

const SETUP_ID = 'setup';
let setupRunId: string | null = null;

/** Runs the setup commands of the front matter again (REH-8). */
export function startSetup(): void {
  const cur = getState().setup;
  if (cur && (cur.status === 'running' || cur.status === 'starting')) return;
  setupRunId = newId();
  setState({ setup: { runId: setupRunId, blockId: SETUP_ID, command: '', status: 'starting', startedAt: Date.now(), chunks: [], bytes: 0 } });
  send({ type: 'setup.start', runId: setupRunId });
}

function updateSetup(runId: string, fn: (r: RunState) => Partial<RunState>): boolean {
  if (runId !== setupRunId) return false;
  setState((s) => (s.setup && s.setup.runId === runId ? { setup: { ...s.setup, ...fn(s.setup) } } : {}));
  return true;
}

function handleSetup(msg: ServerMessage): boolean {
  switch (msg.type) {
    case 'run.started':
      return updateSetup(msg.runId, () => ({ status: 'running', startedAt: msg.startedAt }));
    case 'setup.output':
      return updateSetup(msg.runId, (r) => ({
        command: msg.command,
        chunks: [...r.chunks, { stream: msg.stream, data: msg.data }],
        bytes: r.bytes + msg.data.length,
      }));
    case 'setup.exit':
      return updateSetup(msg.runId, () => ({
        status: msg.ok ? 'passed' : 'failed',
        exitCode: msg.exitCode,
        durationMs: msg.durationMs,
        endedAt: Date.now(),
        ...(msg.error ? { error: msg.error } : {}),
      }));
    case 'run.error':
      return updateSetup(msg.runId, () => ({ status: 'error', error: msg.message }));
    default:
      return false;
  }
}

let installed = false;
export function installRunHandler(): void {
  if (installed) return;
  installed = true;
  onServerMessage(handle);
}
