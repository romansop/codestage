// Syntax highlighting on the server with Shiki (D-8, EL-SNIP-1, EL-SNIP-2).
import { type BundledLanguage, bundledLanguages, createHighlighter, type Highlighter } from 'shiki';
import type { CodeLine, Token } from '../shared/model';

const THEMES = { light: 'github-light', dark: 'github-dark' } as const;
/** Ready at start (EL-SNIP-2). */
const EAGER = ['python', 'yaml', 'json', 'markdown', 'shellscript', 'diff'];
const PLAIN = new Set(['text', 'txt', 'plain', 'plaintext', 'none', '']);

const ALIASES: Record<string, string> = {
  py: 'python',
  yml: 'yaml',
  md: 'markdown',
  sh: 'shellscript',
  bash: 'shellscript',
  shell: 'shellscript',
  zsh: 'shellscript',
  console: 'shellscript',
  jsonl: 'json',
  ndjson: 'json',
  js: 'javascript',
  ts: 'typescript',
};

let highlighterPromise: Promise<Highlighter> | null = null;

export function getHighlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({ themes: [THEMES.light, THEMES.dark], langs: EAGER });
  return highlighterPromise;
}

export type LangResult = { lang: string; known: boolean };

/** Normalises a language name and loads its grammar on first use. Unknown → plain text. */
export async function ensureLanguage(name: string): Promise<LangResult> {
  const lower = name.trim().toLowerCase();
  if (PLAIN.has(lower)) return { lang: 'text', known: true };
  const id = ALIASES[lower] ?? lower;
  const h = await getHighlighter();
  if (h.getLoadedLanguages().includes(id)) return { lang: id, known: true };
  if (id in bundledLanguages) {
    try {
      await h.loadLanguage(id as keyof typeof bundledLanguages);
      return { lang: id, known: true };
    } catch {
      return { lang: 'text', known: false };
    }
  }
  return { lang: 'text', known: false };
}

const EXT_LANG: Record<string, string> = {
  py: 'python',
  pyi: 'python',
  yaml: 'yaml',
  yml: 'yaml',
  json: 'json',
  jsonl: 'json',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'mdx',
  sh: 'shellscript',
  bash: 'shellscript',
  zsh: 'shellscript',
  toml: 'toml',
  ini: 'ini',
  cfg: 'ini',
  txt: 'text',
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  sql: 'sql',
  html: 'html',
  css: 'css',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  rb: 'ruby',
  dockerfile: 'docker',
  xml: 'xml',
  csv: 'csv',
  env: 'dotenv',
  diff: 'diff',
  patch: 'diff',
};

export function languageForFile(path: string): string {
  const base = path.split('/').pop() ?? path;
  if (base.toLowerCase() === 'dockerfile') return 'docker';
  if (base.toLowerCase() === 'makefile') return 'make';
  const ext = base.includes('.') ? base.split('.').pop()!.toLowerCase() : '';
  return EXT_LANG[ext] ?? 'text';
}

function toTokens(lineTokens: { content: string; variants: Record<string, { color?: string; fontStyle?: number }> }[]): Token[] {
  return lineTokens.map((t) => {
    const tok: Token = { c: t.content };
    const l = t.variants.light;
    const d = t.variants.dark;
    if (l?.color) tok.l = l.color;
    if (d?.color) tok.d = d.color;
    const f = l?.fontStyle ?? 0;
    if (f > 0) tok.f = f;
    return tok;
  });
}

/**
 * Highlights text. Returns one entry per line.
 * `firstLine` is the number of the first line; `emphasis` holds line numbers to emphasise.
 */
export async function highlightLines(
  code: string,
  lang: string,
  firstLine = 1,
  emphasis?: Set<number>,
): Promise<CodeLine[]> {
  const text = code.replace(/\r\n/g, '\n');
  const rawLines = text.split('\n');
  if (lang === 'text') {
    return rawLines.map((l, i) => line(firstLine + i, l ? [{ c: l }] : [], emphasis));
  }
  const h = await getHighlighter();
  const result = h.codeToTokensWithThemes(text, { lang: lang as BundledLanguage, themes: THEMES });
  return result.map((toks, i) => line(firstLine + i, toTokens(toks), emphasis));
}

function line(n: number, tokens: Token[], emphasis?: Set<number>): CodeLine {
  const l: CodeLine = { n, tokens };
  if (emphasis?.has(n)) l.emphasis = true;
  return l;
}
