// Shared context and helpers of the resolvers (A-6 step 4).
import { realpathSync, existsSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import type { Block, Diagnostic, FrontMatter, RecordingInfo } from '../../shared/model';
import type { SourceBlock } from '../pipeline/types';

export interface RunSpec {
  blockId: string;
  command: string;
  cwd: string;
  timeoutSec: number;
  expect: number;
  editable: boolean;
  recordingKey: string;
  slide: number;
}

export interface TermSpec {
  blockId: string;
  cwd: string;
  shell: string;
  prefill: string;
}

export interface ResolveContext {
  file: string;
  root: string;
  fm: FrontMatter;
  editor: string;
  locked: boolean;
  /** Absolute paths of files that the document depends on (A-16). */
  watch: Set<string>;
  runs: Map<string, RunSpec>;
  terminals: Map<string, TermSpec>;
  lookupRecording(key: string): RecordingInfo | null;
}

export interface Resolved {
  block: Block;
  diagnostics: Diagnostic[];
}

export type PathCheck = { ok: true; abs: string; rel: string } | { ok: false; message: string; hint: string };

function inside(root: string, abs: string): boolean {
  const rel = relative(root, abs);
  return rel === '' || (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel));
}

/** A `file` path must stay inside the project root, also through symbolic links (FMT-10, SEC-6). */
export function checkProjectFile(root: string, path: string, opts: { mustExist?: boolean } = {}): PathCheck {
  if (isAbsolute(path)) {
    return { ok: false, message: `The path "${path}" is absolute`, hint: 'Write the path relative to the project root.' };
  }
  const abs = resolve(root, path);
  if (!inside(root, abs)) {
    return {
      ok: false,
      message: `The path "${path}" is outside the project root`,
      hint: `Paths are relative to the project root ${root}. Set "root" in the front matter to change it.`,
    };
  }
  if (!existsSync(abs)) {
    // A diff can name a file that the working tree does not have any more.
    if (opts.mustExist === false) return { ok: true, abs, rel: relative(root, abs) };
    return {
      ok: false,
      message: `File not found: ${path}`,
      hint: `The path is relative to the project root ${root}.`,
    };
  }
  let real: string;
  let realRoot: string;
  try {
    real = realpathSync(abs);
    realRoot = realpathSync(root);
  } catch {
    return { ok: false, message: `Cannot read ${path}`, hint: 'Check the file permissions.' };
  }
  if (!inside(realRoot, real)) {
    return {
      ok: false,
      message: `The path "${path}" leads outside the project root through a symbolic link`,
      hint: 'Refer to a file inside the project root.',
    };
  }
  if (!statSync(real).isFile()) {
    return { ok: false, message: `"${path}" is not a file`, hint: 'Refer to a file, not a folder.' };
  }
  return { ok: true, abs, rel: relative(root, abs) };
}

/** Working directory (FMT-10): relative to the project root; it can point outside it. */
export function resolveCwd(ctx: Pick<ResolveContext, 'root' | 'fm'>, cwd: string | undefined): { abs: string; ok: boolean } {
  const abs = resolve(ctx.root, cwd ?? ctx.fm.cwd);
  return { abs, ok: existsSync(abs) && statSync(abs).isDirectory() };
}

/** URL that opens the file at the line in the editor (UI-15, CLI-3). */
export function editorUrl(editor: string, abs: string, line: number): string {
  switch (editor) {
    case 'vscode':
      return `vscode://file${encodeURI(abs)}:${line}`;
    case 'cursor':
      return `cursor://file${encodeURI(abs)}:${line}`;
    case 'idea':
      return `idea://open?file=${encodeURIComponent(abs)}&line=${line}`;
    default:
      return editor.replaceAll('{file}', encodeURI(abs)).replaceAll('{line}', String(line));
  }
}

export function errorBlock(src: SourceBlock, diagnostics: Diagnostic[]): Resolved {
  const withId = diagnostics.map((d) => ({ ...d, blockId: src.id }));
  return {
    block: {
      type: 'error',
      id: src.id,
      original: src.type,
      source: src.source,
      diagnostics: withId,
      line: src.line,
    },
    diagnostics: withId,
  };
}

export function diag(src: SourceBlock, d: Omit<Diagnostic, 'line' | 'column'>): Diagnostic {
  return { line: src.line, column: src.column, blockId: src.id, ...d };
}

export function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

export function num(v: unknown): number | undefined {
  return typeof v === 'number' ? v : undefined;
}
