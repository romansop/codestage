// mermaid resolver (EL-MMD-1, EL-MMD-2). Validation only; the browser draws the diagram (D-8).
import type { SourceBlock } from '../pipeline/types';
import { type Resolved, diag, str } from './context';

type MermaidApi = { parse(text: string): Promise<unknown> };
let mermaidPromise: Promise<MermaidApi> | null = null;

async function loadMermaid(): Promise<MermaidApi> {
  // Loaded only when a demo has a diagram: the import costs start time (NFR-6).
  mermaidPromise ??= import('mermaid').then((m) => m.default as unknown as MermaidApi);
  return mermaidPromise;
}

export async function resolveMermaid(src: SourceBlock): Promise<Resolved> {
  const diagnostics = [];
  const source = src.body;
  try {
    const mermaid = await loadMermaid();
    await mermaid.parse(source);
  } catch (e) {
    const text = String((e as Error)?.message ?? e);
    const m = /line (\d+)/i.exec(text);
    const lineInDiagram = m ? Number(m[1]) : 1;
    const c = /column (\d+)/i.exec(text);
    const first = text.split('\n')[0] ?? text;
    const detail = text.split('\n').slice(1, 4).join('\n').trim();
    diagnostics.push({
      ...diag(src, {
        severity: 'error' as const,
        rule: 'mermaid-syntax',
        message: `Mermaid syntax error: ${first}${detail ? `\n${detail}` : ''}`,
        hint: 'Check the diagram syntax. Common causes: a missing diagram type on the first line (flowchart LR), or brackets and quotes in node text — write A["text (with brackets)"].',
      }),
      // The fence line is line 0 of the diagram (EL-MMD-2).
      line: src.line + lineInDiagram,
      column: c ? Number(c[1]) : 1,
    });
  }
  // The browser shows the error in the block too (EL-MMD-3), so the block keeps its source.
  return { block: { type: 'mermaid', id: src.id, title: str(src.attrs.title), source, line: src.line }, diagnostics };
}
