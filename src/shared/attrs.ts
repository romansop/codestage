// Attribute parser for the first line of a block (FMT-6).
// Syntax: name=value, name="value with spaces", name='value', or a bare name (a flag that is true).

export interface ParsedAttr {
  name: string;
  value: string | true;
  /** Offset of the attribute in the input text, for diagnostics. */
  offset: number;
}

export type AttrParseResult = { ok: true; attrs: ParsedAttr[] } | { ok: false; message: string; offset: number };

export function parseAttributes(text: string): AttrParseResult {
  const attrs: ParsedAttr[] = [];
  let i = 0;
  const n = text.length;
  const isNameChar = (ch: string) => /[A-Za-z0-9_.:-]/.test(ch);
  while (i < n) {
    while (i < n && /\s/.test(text[i]!)) i++;
    if (i >= n) break;
    const start = i;
    while (i < n && isNameChar(text[i]!)) i++;
    const name = text.slice(start, i);
    if (name === '') {
      return { ok: false, message: `Unexpected character "${text[i]}" where an attribute name must start`, offset: i };
    }
    if (text[i] !== '=') {
      if (i < n && !/\s/.test(text[i]!)) {
        return { ok: false, message: `Unexpected character "${text[i]}" after attribute "${name}"`, offset: i };
      }
      attrs.push({ name, value: true, offset: start });
      continue;
    }
    i++; // skip '='
    const quote = text[i];
    if (quote === '"' || quote === "'") {
      i++;
      let value = '';
      let closed = false;
      while (i < n) {
        const ch = text[i]!;
        if (ch === '\\' && i + 1 < n && (text[i + 1] === quote || text[i + 1] === '\\')) {
          value += text[i + 1];
          i += 2;
          continue;
        }
        if (ch === quote) {
          closed = true;
          i++;
          break;
        }
        value += ch;
        i++;
      }
      if (!closed) return { ok: false, message: `The value of "${name}" has no closing ${quote}`, offset: start };
      attrs.push({ name, value, offset: start });
    } else {
      const vStart = i;
      while (i < n && !/\s/.test(text[i]!)) i++;
      const value = text.slice(vStart, i);
      if (value === '') return { ok: false, message: `Attribute "${name}" has "=" but no value`, offset: start };
      attrs.push({ name, value, offset: start });
    }
  }
  return { ok: true, attrs };
}
