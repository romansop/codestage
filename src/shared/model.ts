// Document model (docs/ARCHITECTURE.md A-7). The server builds it; the browser only renders it (D-3).
import type { Root as HastRoot } from 'hast';

export type { HastRoot };

export type OutputView = 'auto' | 'text' | 'json' | 'table' | 'log';
export type ThemeSetting = 'auto' | 'light' | 'dark';

/** One highlighted token: text, colour in the light theme, colour in the dark theme, font style bits. */
export interface Token {
  c: string;
  l?: string;
  d?: string;
  /** Font style: 1 italic, 2 bold, 4 underline. */
  f?: number;
}

/** One highlighted line. `n` is the line number that the viewer shows. */
export interface CodeLine {
  n: number;
  tokens: Token[];
  emphasis?: boolean;
}

export interface DemoDocument {
  version: 1;
  revision: number;
  file: string;
  root: string;
  meta: { title: string; theme: ThemeSetting };
  capabilities: Capabilities;
  slides: Slide[];
  blocks: Record<string, Block>;
  diagnostics: Diagnostic[];
  /** True when the slides come from the last valid version because the current file has a fatal error (A-16). */
  stale: boolean;
}

export interface Capabilities {
  terminal: boolean;
  editable: boolean;
  /** Present mode has setup commands that the Reset control can run (REH-8). */
  setup: boolean;
  /** Why the terminal is not available, when it is not. */
  terminalReason?: string;
}

export interface Slide {
  index: number;
  title: string;
  steps: number;
  content: HastRoot;
  notes: HastRoot | null;
}

export interface SnippetBlock {
  type: 'snippet';
  id: string;
  title?: string;
  lang: string;
  lines: CodeLine[];
  numbers: boolean;
  line: number;
}

export interface CodeBlock {
  type: 'code';
  id: string;
  title: string;
  file: string;
  symbol?: string;
  startLine: number;
  endLine: number;
  lang: string;
  lines: CodeLine[];
  editorUrl: string;
  line: number;
}

export interface DiffLine {
  kind: 'add' | 'del' | 'ctx';
  oldNo?: number;
  newNo?: number;
  tokens: Token[];
}

export interface DiffHunk {
  header: string;
  lines: DiffLine[];
}

export interface DiffFile {
  path: string;
  oldPath?: string;
  status: 'added' | 'deleted' | 'modified' | 'renamed';
  additions: number;
  deletions: number;
  binary: boolean;
  hunks: DiffHunk[];
  editorUrl?: string;
}

export interface DiffBlock {
  type: 'diff';
  id: string;
  title?: string;
  view: 'unified' | 'split';
  range?: string;
  files: DiffFile[];
  line: number;
}

export interface MermaidBlock {
  type: 'mermaid';
  id: string;
  title?: string;
  source: string;
  line: number;
}

export interface RecordingInfo {
  key: string;
  recordedAt: string;
  exitCode: number;
  durationMs: number;
}

export interface RunBlock {
  type: 'run';
  id: string;
  title?: string;
  command: string;
  commandLines: CodeLine[];
  editable: boolean;
  cwd: string;
  timeoutSec: number;
  expect: number;
  view: OutputView;
  recordingKey: string;
  recording: RecordingInfo | null;
  line: number;
}

export interface TerminalBlock {
  type: 'terminal';
  id: string;
  title?: string;
  cwd: string;
  shell: string;
  rows: number;
  prefill: string;
  prefillLines: CodeLine[];
  line: number;
}

export interface OutputBlock {
  type: 'output';
  id: string;
  title?: string;
  view: OutputView;
  text: string;
  file?: string;
  line: number;
}

/** A picture from a project file (EL-IMG-1 … 5). */
export interface ImageBlock {
  type: 'image';
  id: string;
  /** Path relative to the project root; empty for a data: address. */
  file: string;
  alt: string;
  title?: string;
  /** The picture as a data: URL: the browser never asks the server for a file (D-3). */
  src: string;
  bytes: number;
  /** True when the image stands in a sentence. */
  inline: boolean;
  editorUrl?: string;
  line: number;
}

export interface RefBlock {
  type: 'ref';
  id: string;
  label: string;
  file: string;
  symbol?: string;
  startLine: number;
  endLine: number;
  lang: string;
  lines: CodeLine[];
  editorUrl: string;
  line: number;
}

export interface ErrorBlock {
  type: 'error';
  id: string;
  /** Element name of the failed block, for example "code". */
  original: string;
  source: string;
  diagnostics: Diagnostic[];
  line: number;
}

export type Block =
  | SnippetBlock
  | CodeBlock
  | DiffBlock
  | MermaidBlock
  | RunBlock
  | TerminalBlock
  | OutputBlock
  | RefBlock
  | ImageBlock
  | ErrorBlock;

export type BlockType = Block['type'];

export interface Diagnostic {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  hint?: string;
  line: number;
  column: number;
  blockId?: string;
}

/** A recording file (A-13). */
export interface Recording {
  version: 1;
  key: string;
  blockId: string;
  command: string;
  cwd: string;
  exitCode: number;
  durationMs: number;
  recordedAt: string;
  gitCommit: string | null;
  source: 'rehearse' | 'live';
  chunks: RecordingChunk[];
}

export interface RecordingChunk {
  t: number;
  s: 'o' | 'e';
  d: string;
}

/** The front matter of a demo file (FMT-3), after defaults. */
export interface FrontMatter {
  title?: string;
  root?: string;
  cwd: string;
  venv?: string;
  env: Record<string, string>;
  envFile?: string;
  shell: string;
  timeout: number;
  setup: string[];
  mask: string[];
  theme: ThemeSetting;
}
