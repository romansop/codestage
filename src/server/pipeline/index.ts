// The document pipeline (A-6): parse, validate, split, resolve, serialize.
// present, check, and rehearse all run this same function (D-3).
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import type { Yaml } from 'mdast';
import type { Capabilities, DemoDocument, Diagnostic, FrontMatter, RecordingInfo } from '../../shared/model';
import { parseDemo } from './parse';
import { DEFAULT_FRONT_MATTER, projectRoot, readFrontMatter } from './frontmatter';
import { validate } from './validate';
import { splitSlides } from './slides';
import { resolveBlocks } from './resolve';
import { slideToHast } from './serialize';
import type { ResolveContext, RunSpec, TermSpec } from '../resolvers/context';
import { readEnvFile } from '../runner/env';

export interface BuildOptions {
  editor?: string;
  locked?: boolean;
  terminal?: { available: boolean; reason?: string };
  revision?: number;
  lookupRecording?: (key: string) => RecordingInfo | null;
}

export interface BuildResult {
  doc: DemoDocument;
  /** False when the file has a fatal parse error (A-16). */
  parsed: boolean;
  fm: FrontMatter;
  watch: Set<string>;
  watchGit: boolean;
  runs: Map<string, RunSpec>;
  terminals: Map<string, TermSpec>;
}

export async function buildDocument(file: string, opts: BuildOptions = {}): Promise<BuildResult> {
  const abs = resolve(file);
  const watch = new Set<string>([abs]);
  const runs = new Map<string, RunSpec>();
  const terminals = new Map<string, TermSpec>();
  let text: string;
  try {
    text = await readFile(abs, 'utf8');
  } catch (e) {
    const d: Diagnostic = {
      severity: 'error',
      rule: 'file',
      message: `Cannot read the demo file: ${(e as Error).message}`,
      hint: 'Check the path of the demo file.',
      line: 1,
      column: 1,
    };
    return emptyResult(abs, [d], opts, watch);
  }
  text = text.replace(/^\uFEFF/, '');

  // 1 Parse
  const parsed = parseDemo(text);
  if (!parsed.ok) return emptyResult(abs, [parsed.diagnostic], opts, watch, text);
  const tree = parsed.tree;

  // Front matter
  const yamlNode = tree.children[0]?.type === 'yaml' ? (tree.children[0] as Yaml) : null;
  const { fm, diagnostics: fmDiagnostics } = readFrontMatter(yamlNode?.value ?? null, yamlNode?.position?.start.line ?? 1);
  const root = projectRoot(abs, fm.root);

  // 2 Validate
  const validation = validate(tree, text);

  // 3 Split
  const slides = splitSlides(tree, validation);

  // 4 Resolve
  const ctx: ResolveContext = {
    file: abs,
    root,
    fm,
    editor: opts.editor ?? 'vscode',
    locked: !!opts.locked,
    watch,
    watchGit: false,
    runs,
    terminals,
    lookupRecording: opts.lookupRecording ?? (() => null),
  };
  const envDiagnostics: Diagnostic[] = [];
  if (fm.envFile) {
    watch.add(resolve(root, fm.envFile));
    const env = readEnvFile(root, fm.envFile);
    if (env.error) {
      envDiagnostics.push({
        severity: 'error',
        rule: 'frontmatter',
        message: env.error,
        hint: 'envFile is relative to the project root. Create the file, or delete the field.',
        line: (yamlNode?.position?.start.line ?? 1) + 1 + Math.max(0, (yamlNode?.value ?? '').split('\n').findIndex((l) => l.startsWith('envFile:'))),
        column: 1,
      });
    }
  }
  const resolved = await resolveBlocks(validation.blocks, ctx);

  // 5 Serialize
  const outSlides = slides.map((s) => ({
    index: s.index,
    title: s.title,
    steps: s.steps,
    content: slideToHast(s.nodes, s, validation),
    notes: s.notes.length ? slideToHast(s.notes, s, validation) : null,
  }));

  const diagnostics = sortDiagnostics([...fmDiagnostics, ...envDiagnostics, ...validation.diagnostics, ...resolved.diagnostics]);
  const title = fm.title ?? (slides[0]?.hasTitle ? slides[0].title : basename(abs, '.mdx'));
  const doc: DemoDocument = {
    version: 1,
    revision: opts.revision ?? 1,
    file: abs,
    root,
    meta: { title, theme: fm.theme },
    capabilities: capabilities(opts, fm),
    slides: outSlides,
    blocks: resolved.blocks,
    diagnostics,
    stale: false,
  };
  return { doc, parsed: true, fm, watch, watchGit: ctx.watchGit, runs, terminals };
}

function capabilities(opts: BuildOptions, fm: FrontMatter): Capabilities {
  const c: Capabilities = {
    terminal: !opts.locked && !!opts.terminal?.available,
    editable: !opts.locked,
    setup: fm.setup.length > 0,
  };
  if (opts.locked) c.terminalReason = 'Codestage runs with --locked';
  else if (!opts.terminal?.available) c.terminalReason = opts.terminal?.reason ?? 'Terminal is not available on this machine';
  return c;
}

function emptyResult(abs: string, diagnostics: Diagnostic[], opts: BuildOptions, watch: Set<string>, _text?: string): BuildResult {
  const fm = { ...DEFAULT_FRONT_MATTER };
  return {
    doc: {
      version: 1,
      revision: opts.revision ?? 1,
      file: abs,
      root: projectRoot(abs, undefined),
      meta: { title: basename(abs, '.mdx'), theme: 'auto' },
      capabilities: capabilities(opts, fm),
      slides: [],
      blocks: {},
      diagnostics,
      stale: false,
    },
    parsed: false,
    fm,
    watch,
    watchGit: false,
    runs: new Map(),
    terminals: new Map(),
  };
}

export function sortDiagnostics(ds: Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  return ds
    .filter((d) => {
      const k = `${d.line}:${d.column}:${d.rule}:${d.message}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.line - b.line || a.column - b.column);
}
