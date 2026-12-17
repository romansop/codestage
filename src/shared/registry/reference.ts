// The element reference as text and as JSON (CLI-6, AGT-2).
import { ELEMENTS, HTML_TAGS } from './elements';
import type { AttrDef, ElementDef } from './types';

export function attrTypeLabel(def: AttrDef): string {
  switch (def.type) {
    case 'enum':
      return (def.values ?? []).join(', ');
    case 'lines':
      return 'line set';
    case 'integer':
      return 'number';
    case 'ratio':
      return 'ratio';
    default:
      return def.type;
  }
}

export function syntaxOf(el: ElementDef): string {
  if (el.kind === 'markdown') return '![alt text](path "title")';
  const attrs = Object.entries(el.attributes)
    .map(([n, d]) => (d.type === 'flag' ? `[${n}]` : d.required ? `${n}=…` : `[${n}=…]`))
    .join(' ');
  if (el.kind === 'block') {
    const head = el.name === 'snippet' ? '<language>' : el.name;
    return '```' + head + (attrs ? ' ' + attrs : '');
  }
  if (el.inline || el.body === 'none') return `<${el.name}${attrs ? ' ' + attrs : ''} />`;
  return `<${el.name}${attrs ? ' ' + attrs : ''}>…</${el.name}>`;
}

export interface ElementJson {
  name: string;
  kind: string;
  summary: string;
  syntax: string;
  body: string;
  bodyDescription?: string;
  children?: readonly string[];
  parents?: readonly string[];
  attributes: { name: string; type: string; required: boolean; default?: string; description: string }[];
  rules: readonly string[];
  example: string;
  spec: readonly string[];
}

export function elementJson(el: ElementDef): ElementJson {
  return {
    name: el.name,
    kind: el.kind,
    summary: el.summary,
    syntax: syntaxOf(el),
    body: el.body,
    ...(el.bodyDescription ? { bodyDescription: el.bodyDescription } : {}),
    ...(el.children ? { children: el.children } : {}),
    ...(el.parents ? { parents: el.parents } : {}),
    attributes: Object.entries(el.attributes).map(([name, d]) => ({
      name,
      type: attrTypeLabel(d),
      required: !!d.required,
      ...(d.default !== undefined ? { default: d.default } : {}),
      description: d.description,
    })),
    rules: el.rules ?? [],
    example: el.example,
    spec: el.spec,
  };
}

export function referenceJson() {
  return { elements: ELEMENTS.map(elementJson), htmlTags: HTML_TAGS };
}

/** Markdown reference of one element. Used by `codestage elements` and the skill. */
export function elementMarkdown(el: ElementDef): string {
  const out: string[] = [];
  out.push(`### ${el.name === 'snippet' ? 'snippet (any other fence language)' : el.name}`);
  out.push('');
  out.push(el.summary + '.');
  out.push('');
  out.push('`` ' + syntaxOf(el) + ' ``');
  out.push('');
  const attrs = Object.entries(el.attributes);
  if (attrs.length) {
    out.push('| Attribute | Type | Meaning |');
    out.push('|---|---|---|');
    for (const [name, d] of attrs) {
      const req = d.required ? ' Required.' : '';
      const def = d.default !== undefined ? ` Default: ${d.default}.` : '';
      out.push(`| \`${name}\` | ${attrTypeLabel(d)} | ${d.description}.${req}${def} |`);
    }
    out.push('');
  }
  const body =
    el.kind === 'markdown'
      ? 'Markdown syntax: no attributes, no fence.'
      : el.body === 'none'
      ? el.kind === 'block'
        ? 'Body: must be empty.'
        : 'No content.'
      : `${el.kind === 'block' ? 'Body' : 'Content'}: ${el.body}${el.bodyDescription ? ` — ${el.bodyDescription}` : ''}.`;
  out.push(body);
  if (el.children) out.push(`Children: only ${el.children.join(', ')}${el.childCount ? ` (${el.childCount.min} to ${el.childCount.max})` : ''}.`);
  if (el.parents) out.push(`Valid only inside: ${el.parents.join(', ')}.`);
  for (const r of el.rules ?? []) out.push(`- ${r}.`);
  out.push('');
  out.push('````mdx');
  out.push(el.example);
  out.push('````');
  return out.join('\n');
}

export function referenceMarkdown(): string {
  const parts = ELEMENTS.map(elementMarkdown);
  parts.push(`### HTML tags\n\nOnly these HTML tags are valid: ${HTML_TAGS.map((t) => `\`<${t}>\``).join(', ')}. Any other tag is an error.`);
  return parts.join('\n\n');
}
