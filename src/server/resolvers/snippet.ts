// Snippet resolver (EL-SNIP-1, EL-SNIP-2).
import { lineSetToSet, parseLineSet } from '../../shared/lineset';
import { ensureLanguage, highlightLines } from '../highlight';
import type { SourceBlock } from '../pipeline/types';
import { type Resolved, diag, str } from './context';

export async function resolveSnippet(src: SourceBlock): Promise<Resolved> {
  const diagnostics = [];
  const written = src.lang ?? 'text';
  const { lang, known } = await ensureLanguage(written);
  if (!known) {
    diagnostics.push(
      diag(src, {
        severity: 'warning',
        rule: 'unknown-language',
        message: `Unknown language "${written}"; the snippet shows as plain text`,
        hint: 'Use a common language name such as python, yaml, json, bash, typescript, or text.',
      }),
    );
  }
  const hl = str(src.attrs.highlight);
  const r = hl ? parseLineSet(hl) : null;
  const emphasis = r?.ok ? lineSetToSet(r.ranges) : undefined;
  const lines = await highlightLines(src.body, lang, 1, emphasis);
  return {
    block: {
      type: 'snippet',
      id: src.id,
      title: str(src.attrs.title),
      lang: written,
      lines,
      numbers: src.attrs.numbers === true,
      line: src.line,
    },
    diagnostics,
  };
}
