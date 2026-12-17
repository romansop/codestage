// code and Ref resolvers (EL-CODE-1 … EL-CODE-9, EL-REF-1, FMT-10, SEC-6).
import { readFile } from 'node:fs/promises';
import type { CodeLine, Diagnostic } from '../../shared/model';
import { lineSetToSet, parseLineSet, singleRange } from '../../shared/lineset';
import { ensureLanguage, highlightLines, languageForFile } from '../highlight';
import { findSymbol, rankNames, symbolKind } from '../symbols';
import type { SourceBlock } from '../pipeline/types';
import { type ResolveContext, type Resolved, checkProjectFile, diag, editorUrl, errorBlock, num, str } from './context';

const MAX_LINES = 40;

interface Range {
  file: string;
  abs: string;
  start: number;
  end: number;
  total: number;
  text: string;
  symbol?: string;
}

/** Finds the file and the line range of a code block or a Ref. */
async function locate(
  src: SourceBlock,
  ctx: ResolveContext,
  diagnostics: Diagnostic[],
): Promise<Range | null> {
  const path = str(src.attrs.file) ?? '';
  const check = checkProjectFile(ctx.root, path);
  if (!check.ok) {
    diagnostics.push(diag(src, { severity: 'error', rule: 'file', message: check.message, hint: check.hint }));
    return null;
  }
  ctx.watch.add(check.abs);
  let text: string;
  try {
    text = await readFile(check.abs, 'utf8');
  } catch (e) {
    diagnostics.push(
      diag(src, { severity: 'error', rule: 'file', message: `Cannot read ${path}: ${(e as Error).message}`, hint: 'Check the file permissions.' }),
    );
    return null;
  }
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  const total = lines.length;
  const symbol = str(src.attrs.symbol);
  const linesAttr = str(src.attrs.lines);
  const line = num(src.attrs.line);
  let start = 1;
  let end = total;

  if (symbol) {
    if (!symbolKind(path)) {
      diagnostics.push(
        diag(src, {
          severity: 'error',
          rule: 'symbol-file-type',
          message: `symbol works only in Python, YAML, JSON, and Markdown files, not in ${path}`,
          hint: 'Use lines=… for this file type.',
        }),
      );
      return null;
    }
    const found = await findSymbol(path, text, symbol);
    if (!found || !found.ok) {
      const names = found && !found.ok ? rankNames(symbol, found.names) : [];
      diagnostics.push(
        diag(src, {
          severity: 'error',
          rule: 'symbol-not-found',
          message: `${found && !found.ok ? found.message : `Symbol "${symbol}" not found`} in ${path}`,
          hint: names.length ? `Names in the file: ${names.join(', ')}.` : 'Check the name, or use lines=… instead.',
        }),
      );
      return null;
    }
    if (found.warning) diagnostics.push(diag(src, { severity: 'warning', rule: 'symbol-duplicate', message: found.warning, hint: 'Rename one heading, or use lines=… to select another one.' }));
    start = found.start;
    end = found.end;
  } else if (linesAttr) {
    const r = parseLineSet(linesAttr);
    const range = r.ok ? singleRange(r.ranges) : null;
    if (!range) return null; // the validator reported it
    start = range.start;
    end = range.end;
  } else if (line !== undefined) {
    start = line;
    end = line;
  }
  if (start > total || end > total) {
    diagnostics.push(
      diag(src, {
        severity: 'error',
        rule: 'range',
        message: `Lines ${start}-${end} are outside ${path}, which has ${total} lines`,
        hint: `Use a range from 1 to ${total}, or symbol=… so that the range follows the code.`,
      }),
    );
    return null;
  }
  return { file: check.rel, abs: check.abs, start, end, total, text, symbol };
}

async function highlightRange(range: Range, langAttr: string | undefined, emphasis: Set<number>, diagnostics: Diagnostic[], src: SourceBlock) {
  const wanted = langAttr ?? languageForFile(range.file);
  const { lang, known } = await ensureLanguage(wanted);
  if (!known && langAttr) {
    diagnostics.push(diag(src, { severity: 'warning', rule: 'unknown-language', message: `Unknown language "${langAttr}"; the code shows as plain text`, hint: 'Delete lang to use the language of the file extension.' }));
  }
  // Highlight the full file, so that multi-line strings and comments get the right colours, then cut the range.
  const all: CodeLine[] = await highlightLines(range.text.replace(/\r\n/g, '\n'), lang, 1, emphasis);
  return { lang: wanted, lines: all.slice(range.start - 1, range.end) };
}

export async function resolveCode(src: SourceBlock, ctx: ResolveContext): Promise<Resolved> {
  const diagnostics: Diagnostic[] = [];
  const range = await locate(src, ctx, diagnostics);
  if (!range) return errorBlock(src, diagnostics);

  const emphasis = new Set<number>();
  const hl = str(src.attrs.highlight);
  if (hl) {
    const r = parseLineSet(hl);
    if (r.ok) {
      for (const n of lineSetToSet(r.ranges)) {
        if (n >= range.start && n <= range.end) emphasis.add(n);
      }
      const outside = [...lineSetToSet(r.ranges)].filter((n) => n < range.start || n > range.end);
      if (outside.length)
        diagnostics.push(
          diag(src, {
            severity: 'warning',
            rule: 'highlight-range',
            message: `highlight lines ${outside.slice(0, 5).join(', ')} are outside the shown range ${range.start}-${range.end}`,
            hint: 'highlight uses the line numbers of the file.',
          }),
        );
    }
  }
  const mark = str(src.attrs.mark);
  if (mark) {
    const lines = range.text.replace(/\r\n/g, '\n').split('\n');
    let found = 0;
    for (let n = range.start; n <= range.end; n++) {
      if (lines[n - 1]?.includes(mark)) {
        emphasis.add(n);
        found++;
      }
    }
    if (!found)
      diagnostics.push(diag(src, { severity: 'warning', rule: 'mark-not-found', message: `No shown line contains the mark text "${mark}"`, hint: 'mark is plain text, not a pattern. Check spaces and case.' }));
  }
  const count = range.end - range.start + 1;
  if (count > MAX_LINES) {
    diagnostics.push(
      diag(src, {
        severity: 'warning',
        rule: 'too-long',
        message: `The code block shows ${count} lines; more than ${MAX_LINES} lines do not fit on a slide`,
        hint: 'Use symbol=… for one definition, or lines=… for a shorter range.',
      }),
    );
  }
  const { lang, lines } = await highlightRange(range, str(src.attrs.lang), emphasis, diagnostics, src);
  const rangeText =
    range.start === 1 && range.end === range.total ? '' : range.start === range.end ? `:${range.start}` : `:${range.start}-${range.end}`;
  return {
    block: {
      type: 'code',
      id: src.id,
      title: str(src.attrs.title) ?? `${range.file}${rangeText}`,
      file: range.file,
      symbol: range.symbol,
      startLine: range.start,
      endLine: range.end,
      lang,
      lines,
      editorUrl: editorUrl(ctx.editor, range.abs, range.start),
      line: src.line,
    },
    diagnostics,
  };
}

export async function resolveRef(src: SourceBlock, ctx: ResolveContext): Promise<Resolved> {
  const diagnostics: Diagnostic[] = [];
  const range = await locate(src, ctx, diagnostics);
  if (!range) return errorBlock(src, diagnostics);
  const { lang, lines } = await highlightRange(range, undefined, new Set(), diagnostics, src);
  const where = range.start === range.end ? `${range.start}` : `${range.start}-${range.end}`;
  const label = str(src.attrs.label) ?? (range.symbol ? range.symbol : `${range.file}:${where}`);
  return {
    block: {
      type: 'ref',
      id: src.id,
      label,
      file: range.file,
      symbol: range.symbol,
      startLine: range.start,
      endLine: range.end,
      lang,
      lines,
      editorUrl: editorUrl(ctx.editor, range.abs, range.start),
      line: src.line,
    },
    diagnostics,
  };
}
