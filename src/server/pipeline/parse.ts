// Step 1: parse (A-6, D-4). Markdown + GFM + front matter + JSX tags. No MDX expressions, no import/export.
import { unified, type Processor } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkFrontmatter from 'remark-frontmatter';
import { mdxJsx } from 'micromark-extension-mdx-jsx';
import { mdxJsxFromMarkdown } from 'mdast-util-mdx-jsx';
import { mdxMd } from 'micromark-extension-mdx-md';
import * as acorn from 'acorn';
import type { Root } from 'mdast';
import type { Diagnostic } from '../../shared/model';
import { COMPONENT_NAMES, HTML_TAGS } from '../../shared/registry';

// Registers the JSX tag syntax only. `mdxMd` turns off raw HTML and indented code.
function jsxOnly(this: Processor) {
  const data = this.data() as { micromarkExtensions?: unknown[]; fromMarkdownExtensions?: unknown[] };
  (data.micromarkExtensions ??= []).push(mdxMd(), mdxJsx({ acorn, addResult: true }));
  (data.fromMarkdownExtensions ??= []).push(mdxJsxFromMarkdown());
}

const processor = unified().use(remarkParse).use(remarkFrontmatter, ['yaml']).use(remarkGfm).use(jsxOnly);

export type ParseResult = { ok: true; tree: Root } | { ok: false; diagnostic: Diagnostic };

interface MessageLike {
  reason?: string;
  message?: string;
  line?: number | null;
  column?: number | null;
  place?: { line?: number; column?: number; start?: { line: number; column: number } } | null;
  ruleId?: string | null;
}

export function parseDemo(text: string): ParseResult {
  try {
    const tree = processor.parse(text) as Root;
    return { ok: true, tree };
  } catch (err) {
    return { ok: false, diagnostic: parseErrorDiagnostic(err, text) };
  }
}

function parseErrorDiagnostic(err: unknown, text: string): Diagnostic {
  const e = err as MessageLike;
  const place = e.place;
  const reason = (e.reason ?? e.message ?? String(err)).split('\n')[0]!;
  // Some errors carry the position only in the text, for example "(3:1-3:10)".
  const inText = /\((\d+):(\d+)(?:-\d+:\d+)?\)/.exec(reason);
  const line = e.line ?? place?.line ?? place?.start?.line ?? (inText ? Number(inText[1]) : 1);
  const column = e.column ?? place?.column ?? place?.start?.column ?? (inText ? Number(inText[2]) : 1);
  const srcLine = text.split('\n')[line - 1] ?? '';
  return {
    severity: 'error',
    rule: 'syntax',
    message: `Syntax error: ${reason}`,
    hint: hintFor(reason, srcLine, column),
    line,
    column,
  };
}

const KNOWN_TAGS = new Set([...COMPONENT_NAMES, ...HTML_TAGS]);
const TEXT_HINT =
  'A "<" directly before a letter or digit starts a tag. Put text such as List<int> or x<3 in inline code (`List<int>`), or write "a < b" with spaces.';

function hintFor(reason: string, srcLine: string, column: number): string {
  // The tag name in messages such as "Expected a closing tag for `<int>`".
  const named = /`<\/?([^>\s`]*)/.exec(reason)?.[1];
  if (named !== undefined && named !== '' && !KNOWN_TAGS.has(named)) return TEXT_HINT;
  if (/before name|expected a character that can start a name|after name|before attribute/i.test(reason)) return TEXT_HINT;
  if (/closing tag|end of file|end-tag/i.test(reason)) {
    return 'Each <Tag> needs a matching </Tag>, or write it self-closing as <Tag />. Check the names and the nesting. If the "<" is text, put it in inline code.';
  }
  if (/expression|import|export|`\{`/i.test(reason)) {
    return 'An attribute value in braces must be a literal: a number, true, false, or quoted text, for example line={51}.';
  }
  const before = srcLine.slice(0, Math.max(0, column - 1));
  if (before.includes('<')) return TEXT_HINT;
  return 'Correct the syntax at this position. Tags use JSX syntax: <Callout type="info">…</Callout>.';
}
