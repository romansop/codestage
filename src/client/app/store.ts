// One store for the page (A-15): document, navigation, run states, settings.
// Run states and terminal sessions live here, outside the slide components, so they survive navigation and reload.
import { useSyncExternalStore } from 'react';
import type { DemoDocument } from '../../shared/model';
import type { ConnectionState } from './ws';

export type ViewMode = 'slides' | 'scroll';
export type Overlay = null | 'overview' | 'help' | 'diagnostics';
export type ThemeChoice = 'light' | 'dark';

export interface OutputChunk {
  stream: 'stdout' | 'stderr';
  data: string;
}

export interface RunState {
  runId: string;
  blockId: string;
  command: string;
  status: 'starting' | 'running' | 'passed' | 'failed' | 'timedout' | 'stopped' | 'error';
  startedAt: number;
  endedAt?: number;
  exitCode?: number | null;
  signal?: string | null;
  durationMs?: number;
  truncated?: boolean;
  recorded?: boolean;
  chunks: OutputChunk[];
  bytes: number;
  error?: string;
  /** Recorded output shown instead of a live run (REH-5, REH-6). */
  recording?: { recordedAt: string };
}

export interface State {
  doc: DemoDocument | null;
  connection: ConnectionState;
  slide: number;
  step: number;
  view: ViewMode;
  overlay: Overlay;
  diagnosticsDismissed: number;
  theme: ThemeChoice;
  fontScale: number;
  runs: Record<string, RunState>;
  /** Edited command text per editable block (EL-RUN-3). */
  edits: Record<string, string>;
  fullscreen: string | null;
  setup: RunState | null;
}

type Listener = () => void;

function systemTheme(): ThemeChoice {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function loadSettings(): { theme?: ThemeChoice; fontScale?: number } {
  try {
    return JSON.parse(localStorage.getItem('codestage.settings') ?? '{}') as { theme?: ThemeChoice; fontScale?: number };
  } catch {
    return {};
  }
}

const saved = loadSettings();

let state: State = {
  doc: null,
  connection: 'connecting',
  slide: 1,
  step: 0,
  view: 'slides',
  overlay: null,
  diagnosticsDismissed: 0,
  theme: saved.theme ?? systemTheme(),
  fontScale: saved.fontScale ?? 1,
  runs: {},
  edits: {},
  fullscreen: null,
  setup: null,
};
const listeners = new Set<Listener>();

export function getState(): State {
  return state;
}

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)): void {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  if ('theme' in p || 'fontScale' in p) {
    try {
      localStorage.setItem('codestage.settings', JSON.stringify({ theme: state.theme, fontScale: state.fontScale }));
    } catch {
      // private mode
    }
  }
  for (const l of listeners) l();
}

export function updateRun(blockId: string, fn: (r: RunState) => RunState): void {
  setState((s) => {
    const r = s.runs[blockId];
    if (!r) return {};
    return { runs: { ...s.runs, [blockId]: fn(r) } };
  });
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/** Applies the document's theme setting when the user has not chosen one. */
export function initialTheme(doc: DemoDocument): void {
  if (saved.theme) return;
  if (doc.meta.theme === 'light' || doc.meta.theme === 'dark') setState({ theme: doc.meta.theme });
}
