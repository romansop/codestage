// run, terminal, and output resolvers (EL-RUN-1 … 5, EL-TERM-*, EL-OUT-1 … 3).
import { readFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Diagnostic, OutputView } from '../../shared/model';
import { highlightLines } from '../highlight';
import { recordingKey } from '../recordings/key';
import type { SourceBlock } from '../pipeline/types';
import { type ResolveContext, type Resolved, checkProjectFile, diag, errorBlock, num, resolveCwd, str } from './context';

function cwdDiagnostic(src: SourceBlock, ctx: ResolveContext, cwdAttr: string | undefined, abs: string): Diagnostic {
  return diag(src, {
    severity: 'error',
    rule: 'cwd',
    message: `Working directory not found: ${cwdAttr ?? ctx.fm.cwd} (${abs})`,
    hint: 'cwd is relative to the project root. Check the path, or set cwd in the front matter.',
  });
}

export async function resolveRun(src: SourceBlock, ctx: ResolveContext): Promise<Resolved> {
  const cwdAttr = str(src.attrs.cwd);
  const cwd = resolveCwd(ctx, cwdAttr);
  if (!cwd.ok) return errorBlock(src, [cwdDiagnostic(src, ctx, cwdAttr, cwd.abs)]);
  // The body is the command; a trailing line end is not part of it.
  const command = src.body.replace(/\s+$/, '');
  const id = src.id;
  const key = recordingKey(src.explicitId ?? id, command, cwd.abs);
  const timeoutSec = num(src.attrs.timeout) ?? ctx.fm.timeout;
  const expect = num(src.attrs.expect) ?? 0;
  const editable = src.attrs.editable === true && !ctx.locked;
  ctx.runs.set(id, { blockId: id, command, cwd: cwd.abs, timeoutSec, expect, editable, recordingKey: key, slide: src.slide });
  const diagnostics: Diagnostic[] = [];
  if (src.attrs.editable === true && ctx.locked) {
    // Not an error: with --locked the block shows as fixed (SEC-5).
  }
  return {
    block: {
      type: 'run',
      id,
      title: str(src.attrs.title),
      command,
      commandLines: await highlightLines(command, 'shellscript'),
      editable,
      cwd: relative(ctx.root, cwd.abs) || '.',
      timeoutSec,
      expect,
      view: (str(src.attrs.view) as OutputView | undefined) ?? 'auto',
      recordingKey: key,
      recording: ctx.lookupRecording(key),
      line: src.line,
    },
    diagnostics,
  };
}

export async function resolveTerminal(src: SourceBlock, ctx: ResolveContext): Promise<Resolved> {
  const cwdAttr = str(src.attrs.cwd);
  const cwd = resolveCwd(ctx, cwdAttr);
  if (!cwd.ok) return errorBlock(src, [cwdDiagnostic(src, ctx, cwdAttr, cwd.abs)]);
  const shell = str(src.attrs.shell) ?? process.env.SHELL ?? '/bin/bash';
  const prefill = src.body.replace(/\s+$/, '');
  ctx.terminals.set(src.id, { blockId: src.id, cwd: cwd.abs, shell, prefill });
  return {
    block: {
      type: 'terminal',
      id: src.id,
      title: str(src.attrs.title),
      cwd: relative(ctx.root, cwd.abs) || '.',
      shell,
      rows: num(src.attrs.rows) ?? 16,
      prefill,
      prefillLines: prefill ? await highlightLines(prefill, 'shellscript') : [],
      line: src.line,
    },
    diagnostics: [],
  };
}

export async function resolveOutput(src: SourceBlock, ctx: ResolveContext): Promise<Resolved> {
  const view = (str(src.attrs.view) as OutputView | undefined) ?? 'auto';
  const path = str(src.attrs.file);
  if (!path) {
    return { block: { type: 'output', id: src.id, title: str(src.attrs.title), view, text: src.body, line: src.line }, diagnostics: [] };
  }
  const check = checkProjectFile(ctx.root, path);
  if (!check.ok) return errorBlock(src, [diag(src, { severity: 'error', rule: 'file', message: check.message, hint: check.hint })]);
  ctx.watch.add(check.abs); // reload when the file changes (EL-OUT-2)
  let text = await readFile(check.abs, 'utf8');
  if (/\.ya?ml$/i.test(path)) {
    // A YAML file shows as JSON in the tree or table view (EL-OUT-3).
    try {
      text = JSON.stringify(parseYaml(text), null, 2);
    } catch (e) {
      return errorBlock(src, [
        diag(src, {
          severity: 'error',
          rule: 'output-file',
          message: `${path} is not valid YAML: ${(e as Error).message.split('\n')[0]}`,
          hint: 'Correct the YAML file, or show it with a code block.',
        }),
      ]);
    }
  }
  return {
    block: { type: 'output', id: src.id, title: str(src.attrs.title) ?? check.rel, view, text, file: check.rel, line: src.line },
    diagnostics: [],
  };
}
