// YAML and JSON key path lookup with the yaml library (D-9, EL-CODE-8).
// JSON uses the same parser: YAML syntax contains JSON syntax.
import { LineCounter, isMap, isScalar, isSeq, parseDocument, type Node } from 'yaml';
import type { SymbolResult } from './types';

export function findKeyPath(text: string, symbol: string): SymbolResult {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, keepSourceTokens: false, uniqueKeys: false });
  if (doc.errors.length) {
    const e = doc.errors[0]!;
    return { ok: false, message: `The file is not valid YAML or JSON: ${e.message.split('\n')[0]}`, names: [] };
  }
  const path = symbol.split('.');
  let node: Node | null = doc.contents as Node | null;
  let startOffset: number | null = null;
  let endOffset: number | null = null;
  for (let i = 0; i < path.length; i++) {
    const seg = path[i]!;
    if (isMap(node)) {
      const pair = node.items.find((p) => {
        const k = p.key;
        return isScalar(k) ? String(k.value) === seg : String(k) === seg;
      });
      if (!pair) {
        return {
          ok: false,
          message: `Key "${seg}" not found${i > 0 ? ` under "${path.slice(0, i).join('.')}"` : ''}`,
          names: node.items.map((p) => path.slice(0, i).concat(isScalar(p.key) ? String(p.key.value) : String(p.key)).join('.')),
        };
      }
      const keyNode = pair.key as Node | null;
      const value = pair.value as Node | null;
      startOffset = keyNode?.range?.[0] ?? value?.range?.[0] ?? null;
      endOffset = value?.range?.[1] ?? keyNode?.range?.[1] ?? null;
      node = value;
    } else if (isSeq(node)) {
      if (!/^\d+$/.test(seg)) {
        return {
          ok: false,
          message: `"${path.slice(0, i).join('.')}" is a list; select an item by number from 0, not "${seg}"`,
          names: node.items.map((_, j) => path.slice(0, i).concat(String(j)).join('.')),
        };
      }
      const idx = Number(seg);
      const item = node.items[idx] as Node | undefined;
      if (!item) {
        return {
          ok: false,
          message: `List "${path.slice(0, i).join('.')}" has ${node.items.length} items; item ${idx} does not exist`,
          names: node.items.map((_, j) => path.slice(0, i).concat(String(j)).join('.')),
        };
      }
      startOffset = item.range?.[0] ?? null;
      endOffset = item.range?.[1] ?? null;
      node = item;
    } else {
      return {
        ok: false,
        message: `"${path.slice(0, i).join('.') || '(document)'}" has no keys`,
        names: [],
      };
    }
  }
  if (startOffset === null || endOffset === null) return { ok: false, message: `Key "${symbol}" not found`, names: [] };
  const start = lineCounter.linePos(startOffset).line;
  // The end offset can sit at the start of the next line; step back over line ends.
  let e = Math.max(startOffset, endOffset - 1);
  while (e > startOffset && (text[e] === '\n' || text[e] === '\r')) e--;
  let end = lineCounter.linePos(e).line;
  // A JSON value ends at its closing bracket; include a following comma line only if on the same line (already).
  if (end < start) end = start;
  return { ok: true, start, end };
}
