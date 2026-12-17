// Markdown heading lookup (D-9, EL-CODE-9): the heading and its section.
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkFrontmatter from 'remark-frontmatter';
import type { Heading, Nodes, Root } from 'mdast';
import type { SymbolResult } from './types';

const processor = unified().use(remarkParse).use(remarkFrontmatter, ['yaml', 'toml']).use(remarkGfm);

function text(node: Nodes): string {
  if ('value' in node && typeof node.value === 'string') return node.value;
  if ('children' in node) return (node.children as Nodes[]).map(text).join('');
  return '';
}

export function findHeading(source: string, symbol: string): SymbolResult {
  const tree = processor.parse(source) as Root;
  const headings = tree.children.filter((n): n is Heading => n.type === 'heading');
  const wanted = symbol.trim().toLowerCase();
  const matches = headings.filter((h) => text(h).trim().toLowerCase() === wanted);
  if (matches.length === 0) {
    return { ok: false, message: `Heading "${symbol}" not found`, names: headings.map((h) => text(h).trim()) };
  }
  const h = matches[0]!;
  const start = h.position!.start.line;
  const next = headings.find((o) => o.position!.start.line > start && o.depth <= h.depth);
  const lines = source.split('\n');
  let end = next ? next.position!.start.line - 1 : lines.length;
  while (end > start && (lines[end - 1] ?? '').trim() === '') end--;
  const result: SymbolResult = { ok: true, start, end };
  if (matches.length > 1) {
    result.warning = `The file has ${matches.length} headings "${symbol}"; Codestage shows the first one, on line ${start}`;
  }
  return result;
}
