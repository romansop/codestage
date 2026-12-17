// A readable, stable form of a DemoDocument for snapshots: absolute paths removed, tokens joined to text.
import type { Block, CodeLine, DemoDocument } from '../../src/shared/model';

function text(lines: CodeLine[]): string[] {
  return lines.map((l) => `${String(l.n).padStart(3)}${l.emphasis ? '*' : ' '} ${l.tokens.map((t) => t.c).join('')}`);
}

function block(b: Block, root: string): unknown {
  const copy: Record<string, unknown> = { ...b };
  if ('lines' in b) copy.lines = text(b.lines);
  if ('commandLines' in b) delete copy.commandLines;
  if ('prefillLines' in b) delete copy.prefillLines;
  for (const k of ['editorUrl', 'cwd', 'file'] as const) {
    if (typeof copy[k] === 'string') copy[k] = (copy[k] as string).replaceAll(root, '<root>');
  }
  if (b.type === 'diff') {
    copy.files = b.files.map((f) => ({
      ...f,
      editorUrl: undefined,
      hunks: f.hunks.map((h) => ({
        header: h.header,
        lines: h.lines.map((l) => `${l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : ' '}${l.tokens.map((t) => t.c).join('')}`),
      })),
    }));
  }
  return copy;
}

export function summarize(doc: DemoDocument): unknown {
  const root = doc.root;
  return {
    meta: doc.meta,
    slides: doc.slides.map((s) => ({ index: s.index, title: s.title, steps: s.steps, content: s.content, notes: s.notes })),
    blocks: Object.fromEntries(Object.entries(doc.blocks).map(([id, b]) => [id, block(b, root)])),
    diagnostics: doc.diagnostics,
  };
}
