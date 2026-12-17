// Step 2: validate (A-6, AGT-3). Each diagnostic has a rule, a position, a message, and a hint.
import type { Code, Heading, Image, Nodes, Paragraph, Root } from 'mdast';
import type { MdxJsxAttribute, MdxJsxExpressionAttribute } from 'mdast-util-mdx-jsx';
import type { Diagnostic } from '../../shared/model';
import { parseAttributes } from '../../shared/attrs';
import { parseLineSet, singleRange } from '../../shared/lineset';
import {
  COMPONENT_NAMES,
  HTML_TAGS,
  type AttrValue,
  type ElementDef,
  type RawAttrValue,
  checkAttributes,
  getElement,
  isReservedBlockType,
} from '../../shared/registry';
import {
  type JsxElement,
  type SourceBlock,
  type SourceBlockType,
  type SourceComponent,
  type ValidationResult,
  hasChildren,
  isJsx,
} from './types';

interface Ctx {
  lines: string[];
  diagnostics: Diagnostic[];
  blocks: SourceBlock[];
  blockByNode: Map<Nodes, SourceBlock>;
  components: Map<Nodes, SourceComponent>;
}

export function validate(tree: Root, text: string): ValidationResult {
  const ctx: Ctx = {
    lines: text.split('\n'),
    diagnostics: [],
    blocks: [],
    blockByNode: new Map(),
    components: new Map(),
  };
  walk(tree, [], ctx);
  checkDuplicateIds(ctx);
  return { blocks: ctx.blocks, blockByNode: ctx.blockByNode, components: ctx.components, diagnostics: ctx.diagnostics };
}

function pos(node: Nodes): { line: number; column: number } {
  return { line: node.position?.start.line ?? 1, column: node.position?.start.column ?? 1 };
}

function walk(node: Nodes, ancestors: string[], ctx: Ctx): void {
  if (node.type === 'code') {
    handleCode(node, ctx);
    return;
  }
  if (isJsx(node)) {
    handleJsx(node, ancestors, ctx);
    const name = node.name ?? '';
    for (const child of node.children) walk(child as Nodes, [...ancestors, name], ctx);
    return;
  }
  if (node.type === 'image') {
    handleImage(node, true, ctx);
    return;
  }
  if (node.type === 'imageReference') {
    ctx.diagnostics.push({
      severity: 'error',
      rule: 'image-reference',
      message: 'A reference-style image is not supported',
      hint: 'Write the path in the image: ![alt text](path/to/picture.png).',
      ...pos(node),
    });
    return;
  }
  if (node.type === 'heading') checkSlideBreak(node, ctx);
  if (node.type === 'paragraph') {
    checkEsmText(node, ancestors, ctx);
    if (imagesAlone(node)) {
      for (const child of node.children) if (child.type === 'image') handleImage(child, false, ctx);
      return;
    }
  }
  if (hasChildren(node)) for (const child of node.children) walk(child as Nodes, ancestors, ctx);
}

// ---------- images (EL-IMG-1 … 5) ----------

/** True when the paragraph holds only images, apart from white space and line breaks: they show as blocks. */
export function imagesAlone(node: Paragraph): boolean {
  let images = 0;
  for (const c of node.children) {
    if (c.type === 'image') images++;
    else if (c.type === 'break') continue;
    else if (c.type === 'text' && c.value.trim() === '') continue;
    else return false;
  }
  return images > 0;
}

export const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

function handleImage(node: Image, inline: boolean, ctx: Ctx): void {
  const { line, column } = pos(node);
  const el = getElement('image')!;
  const url = node.url.trim();
  const diagnostics: Diagnostic[] = [];
  const add = (d: Omit<Diagnostic, 'line' | 'column'>) => diagnostics.push({ ...d, line, column });
  if (url === '') {
    add({ severity: 'error', rule: 'file', message: 'The image has no path', hint: 'Write the path in the parentheses: ![alt text](path/to/picture.png).' });
  } else if (/^data:/i.test(url)) {
    if (!/^data:image\/(png|jpeg|gif|svg\+xml|webp)[;,]/i.test(url))
      add({ severity: 'error', rule: 'image-type', message: 'The data: address is not a PNG, JPEG, GIF, SVG, or WebP picture', hint: 'Save the picture in the project and use its path.' });
  } else if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) {
    add({
      severity: 'error',
      rule: 'image-remote',
      message: `The image address "${url}" is on another machine; the page loads nothing from the network`,
      hint: 'Save the picture in the project, for example docs/screenshots/, and write its path relative to the project root.',
    });
  } else {
    const ext = (/\.[a-z0-9]+$/i.exec(url.split(/[?#]/)[0] ?? '')?.[0] ?? '').toLowerCase();
    if (!IMAGE_TYPES[ext])
      add({ severity: 'error', rule: 'image-type', message: `"${url}" is not a PNG, JPEG, GIF, SVG, or WebP file`, hint: 'Use a file with the extension .png, .jpg, .jpeg, .gif, .svg, or .webp.' });
  }
  if (!node.alt?.trim())
    add({ severity: 'warning', rule: 'image-alt', message: 'The image has no alt text', hint: 'Describe the picture in the brackets: ![The import report](…). It is also the header text.' });
  const valid = !diagnostics.some((d) => d.severity === 'error');
  ctx.diagnostics.push(...diagnostics);
  const block: SourceBlock = {
    type: 'image',
    element: el,
    node,
    attrs: { file: url, alt: node.alt ?? '', ...(node.title ? { title: node.title } : {}), inline },
    body: '',
    valid,
    diagnostics,
    id: '',
    slide: 0,
    line,
    column,
    source: sourceOf(node, ctx) || `![${node.alt ?? ''}](${url})`,
  };
  ctx.blocks.push(block);
  ctx.blockByNode.set(node, block);
}

// ---------- fenced blocks ----------

function handleCode(node: Code, ctx: Ctx): void {
  const { line, column } = pos(node);
  const reserved = isReservedBlockType(node.lang);
  const type: SourceBlockType = reserved ? (node.lang as SourceBlockType) : 'snippet';
  const element = getElement(type)!;
  const meta = node.meta ?? '';
  const body = node.value;
  const diagnostics: Diagnostic[] = [];
  const fenceLine = ctx.lines[line - 1] ?? '';
  const metaStart = meta ? fenceLine.indexOf(meta) : -1;
  const colAt = (offset: number) => (metaStart >= 0 ? metaStart + offset + 1 : column);
  const add = (d: Omit<Diagnostic, 'line' | 'column'> & { column?: number; line?: number }) =>
    diagnostics.push({ line, column, ...d });

  const raw: Record<string, RawAttrValue> = {};
  const offsets: Record<string, number> = {};
  const parsed = parseAttributes(meta);
  if (!parsed.ok) {
    add({
      severity: reserved ? 'error' : 'warning',
      rule: 'attributes',
      message: `Cannot read the attributes of the ${type} block: ${parsed.message}`,
      hint: 'Write attributes as name=value, name="value with spaces", or a bare flag name.',
      column: colAt(parsed.offset),
    });
  } else {
    for (const a of parsed.attrs) {
      if (a.name in raw) {
        add({
          severity: 'error',
          rule: 'attributes',
          message: `Attribute "${a.name}" appears twice`,
          hint: 'Write each attribute once.',
          column: colAt(a.offset),
        });
      }
      raw[a.name] = a.value;
      offsets[a.name] = a.offset;
    }
  }

  let attrs: Record<string, AttrValue> = { ...raw };
  const check = checkAttributes(element, raw);
  if (check.ok) {
    attrs = check.values;
  } else {
    for (const issue of check.issues) {
      if (!reserved && issue.kind === 'unknown') {
        // Standard Markdown code blocks work without change (FMT-7): unknown snippet attributes are ignored.
        add({
          severity: 'warning',
          rule: 'attributes',
          message: `${issue.message} on a snippet; Codestage ignores it`,
          hint: `Snippet attributes: ${Object.keys(element.attributes).join(', ')}.`,
          column: colAt(offsets[issue.attribute ?? ''] ?? 0),
        });
        delete attrs[issue.attribute ?? ''];
        continue;
      }
      add({
        severity: 'error',
        rule: 'attributes',
        message: `${type} block: ${issue.message}`,
        hint: attributeHint(element, issue.attribute),
        column: colAt(offsets[issue.attribute ?? ''] ?? 0),
      });
    }
    if (!reserved && diagnostics.every((d) => d.severity === 'warning')) {
      const again = checkAttributes(element, Object.fromEntries(Object.entries(raw).filter(([k]) => k in element.attributes)));
      if (again.ok) attrs = again.values;
    }
  }

  checkBlockBody(type, attrs, body, add);
  checkBlockCombinations(type, attrs, add);

  const explicitId = typeof attrs.id === 'string' ? attrs.id : undefined;
  const block: SourceBlock = {
    type,
    element,
    node,
    attrs,
    lang: reserved ? undefined : (node.lang ?? 'text'),
    body,
    valid: !diagnostics.some((d) => d.severity === 'error'),
    diagnostics,
    explicitId,
    id: '',
    slide: 0,
    line,
    column,
    source: sourceOf(node, ctx),
  };
  ctx.blocks.push(block);
  ctx.blockByNode.set(node, block);
  ctx.diagnostics.push(...diagnostics);
}

type Add = (d: Omit<Diagnostic, 'line' | 'column'> & { column?: number; line?: number }) => void;

function checkBlockBody(type: SourceBlockType, attrs: Record<string, AttrValue>, body: string, add: Add): void {
  const empty = body.trim() === '';
  switch (type) {
    case 'code':
      if (!empty)
        add({
          severity: 'error',
          rule: 'body',
          message: 'A code block reads its code from the file; its body must be empty',
          hint: 'Delete the lines between the fences. To show code written in the demo file, use a snippet: ```python',
        });
      break;
    case 'diff':
      if (attrs.range !== undefined && !empty)
        add({
          severity: 'error',
          rule: 'body',
          message: 'A diff block with range reads the diff from git; its body must be empty',
          hint: 'Delete the body, or delete range to show the body as a literal diff.',
        });
      if (attrs.range === undefined && empty)
        add({
          severity: 'error',
          rule: 'body',
          message: 'A diff block needs a range or a literal diff in the body',
          hint: 'Add range=main..HEAD, or put a unified diff in the body.',
        });
      break;
    case 'mermaid':
      if (empty)
        add({ severity: 'error', rule: 'body', message: 'A mermaid block needs a diagram in the body', hint: 'Write the Mermaid source between the fences, for example "flowchart LR" and "A --> B".' });
      break;
    case 'run':
      if (empty)
        add({ severity: 'error', rule: 'body', message: 'A run block needs a command in the body', hint: 'Write the command between the fences.' });
      break;
    case 'output':
      if (attrs.file !== undefined && !empty)
        add({ severity: 'error', rule: 'body', message: 'An output block with file must have an empty body', hint: 'Use either file or a body.' });
      if (attrs.file === undefined && empty)
        add({ severity: 'error', rule: 'body', message: 'An output block needs file or a body', hint: 'Add file=path/to/data.json, or put the content in the body.' });
      break;
    case 'snippet':
      break;
    default:
      break;
  }
}

function checkBlockCombinations(type: SourceBlockType, attrs: Record<string, AttrValue>, add: Add): void {
  if (type === 'code' || type === 'ref') {
    const used = ['line', 'lines', 'symbol'].filter((k) => attrs[k] !== undefined);
    if (used.length > 1)
      add({
        severity: 'error',
        rule: 'attributes',
        message: `Use only one of ${used.join(' and ')}`,
        hint: 'symbol finds the part by name; lines shows a fixed range. Keep one of them.',
      });
    if (typeof attrs.lines === 'string') {
      const r = parseLineSet(attrs.lines);
      if (r.ok && !singleRange(r.ranges))
        add({
          severity: 'error',
          rule: 'attributes',
          message: `lines must be one continuous range, not "${attrs.lines}"`,
          hint: 'Write one range such as lines=10-24. To emphasise single lines, use highlight.',
        });
    }
  }
  if (type === 'diff' && typeof attrs.range === 'string' && attrs.range.trim().startsWith('-')) {
    add({
      severity: 'error',
      rule: 'attributes',
      message: `The diff range "${attrs.range}" starts with "-"`,
      hint: 'A range is a git revision range such as main..HEAD. Options are not allowed.',
    });
  }
}

function attributeHint(el: ElementDef, attribute: string | undefined): string {
  const names = Object.keys(el.attributes);
  if (attribute && !(attribute in el.attributes)) {
    const close = closest(attribute, names);
    return `Valid attributes of ${el.name}: ${names.join(', ') || 'none'}.${close ? ` Did you mean "${close}"?` : ''}`;
  }
  const def = attribute ? el.attributes[attribute] : undefined;
  if (def) {
    const values = def.values ? ` Values: ${def.values.join(', ')}.` : '';
    return `${attribute}: ${def.description}.${values}`;
  }
  return `Valid attributes of ${el.name}: ${names.join(', ')}.`;
}

// ---------- components ----------

function attrRaw(
  attr: MdxJsxAttribute | MdxJsxExpressionAttribute,
  el: string,
  node: JsxElement,
  ctx: Ctx,
  diagnostics: Diagnostic[],
): [string, RawAttrValue] | null {
  const { line, column } = pos(node);
  if (attr.type === 'mdxJsxExpressionAttribute') {
    diagnostics.push({
      severity: 'error',
      rule: 'attribute-literal',
      message: `<${el}> has a spread attribute {${attr.value}}`,
      hint: 'Write each attribute as name="text" or name={literal}. Expressions are not supported.',
      line: attr.position?.start.line ?? line,
      column: attr.position?.start.column ?? column,
    });
    return null;
  }
  const v = attr.value;
  if (v === null || v === undefined) return [attr.name, true];
  if (typeof v === 'string') return [attr.name, v];
  // Expression value: must be one literal (FMT-8).
  const estree = (v.data as { estree?: { body?: { type: string; expression?: { type: string; value?: unknown } }[] } } | undefined)
    ?.estree;
  const stmt = estree?.body?.[0];
  const expr = stmt?.type === 'ExpressionStatement' ? stmt.expression : undefined;
  if (estree?.body?.length === 1 && expr?.type === 'Literal' && ['string', 'number', 'boolean'].includes(typeof expr.value)) {
    return [attr.name, expr.value as RawAttrValue];
  }
  diagnostics.push({
    severity: 'error',
    rule: 'attribute-literal',
    message: `Attribute "${attr.name}" of <${el}> is the expression {${v.value}}`,
    hint: `An attribute in braces must be a literal: a number, true, false, or quoted text. Example: ${attr.name}={51} or ${attr.name}="text".`,
    line: attr.position?.start.line ?? line,
    column: attr.position?.start.column ?? column,
  });
  return null;
}

/** Child elements of a component. Inline tags inside a paragraph count as children too. */
function childElements(node: JsxElement): { elements: JsxElement[]; otherContent: Nodes | null } {
  const elements: JsxElement[] = [];
  let otherContent: Nodes | null = null;
  const visit = (n: Nodes) => {
    if (isJsx(n)) elements.push(n);
    else if (n.type === 'paragraph') for (const c of (n as Paragraph).children) visit(c as Nodes);
    else if (n.type === 'text' && n.value.trim() === '') return;
    else otherContent ??= n;
  };
  for (const c of node.children) visit(c as Nodes);
  return { elements, otherContent };
}

function handleJsx(node: JsxElement, ancestors: string[], ctx: Ctx): void {
  const { line, column } = pos(node);
  const diagnostics: Diagnostic[] = [];
  const name = node.name;
  if (!name) {
    diagnostics.push({
      severity: 'error',
      rule: 'unknown-element',
      message: 'Fragments (<>…</>) are not supported',
      hint: 'Delete <> and </>.',
      line,
      column,
    });
    ctx.components.set(node, { name: '', valid: false, known: false, attrs: {} });
    ctx.diagnostics.push(...diagnostics);
    return;
  }
  if ((HTML_TAGS as readonly string[]).includes(name)) {
    if (node.attributes.length > 0) {
      diagnostics.push({
        severity: 'error',
        rule: 'attributes',
        message: `<${name}> takes no attributes`,
        hint: `Write <${name}> without attributes.`,
        line,
        column,
      });
    }
    ctx.components.set(node, { name, valid: diagnostics.length === 0, known: true, attrs: {} });
    ctx.diagnostics.push(...diagnostics);
    return;
  }
  const el = getElement(name);
  if (!el || el.kind !== 'component') {
    const lower = name[0] === name[0]?.toLowerCase();
    const close = closest(name, COMPONENT_NAMES);
    diagnostics.push({
      severity: 'error',
      rule: 'unknown-element',
      message: `Unknown element <${name}>`,
      hint: lower
        ? `HTML tags other than ${HTML_TAGS.map((t) => `<${t}>`).join(', ')} are not supported. Use Markdown (**bold**, *italic*, \`code\`) or a component: ${COMPONENT_NAMES.join(', ')}. If "<${name}" is text, put it in inline code.`
        : `Valid components: ${COMPONENT_NAMES.join(', ')}.${close ? ` Did you mean <${close}>?` : ''}`,
      line,
      column,
    });
    ctx.components.set(node, { name, valid: false, known: false, attrs: {} });
    ctx.diagnostics.push(...diagnostics);
    return;
  }

  const raw: Record<string, RawAttrValue> = {};
  for (const a of node.attributes) {
    const kv = attrRaw(a, name, node, ctx, diagnostics);
    if (!kv) continue;
    if (kv[0] in raw) {
      diagnostics.push({ severity: 'error', rule: 'attributes', message: `Attribute "${kv[0]}" appears twice on <${name}>`, hint: 'Write each attribute once.', line, column });
    }
    raw[kv[0]] = kv[1];
  }
  let attrs: Record<string, AttrValue> = { ...raw };
  const check = checkAttributes(el, raw);
  if (check.ok) attrs = check.values;
  else
    for (const issue of check.issues) {
      diagnostics.push({
        severity: 'error',
        rule: 'attributes',
        message: `<${name}>: ${issue.message}`,
        hint: attributeHint(el, issue.attribute),
        line,
        column,
      });
    }

  const parent = ancestors[ancestors.length - 1];
  if (el.parents && (!parent || !el.parents.includes(parent))) {
    diagnostics.push({
      severity: 'error',
      rule: 'children',
      message: `<${name}> is valid only directly inside <${el.parents.join('> or <')}>`,
      hint: `Put <${name}> inside <${el.parents[0]}>. Example:\n${getElement(el.parents[0]!)?.example ?? ''}`,
      line,
      column,
    });
  }
  if (el.children) {
    const { elements, otherContent } = childElements(node);
    const wrong = elements.filter((c) => !el.children!.includes(c.name ?? ''));
    if (otherContent || wrong.length) {
      const at = otherContent ? pos(otherContent) : wrong[0] ? pos(wrong[0]) : { line, column };
      diagnostics.push({
        severity: 'error',
        rule: 'children',
        message: `<${name}> can contain only <${el.children.join('>, <')}>`,
        hint: `Put the content inside a <${el.children[0]}>. Example:\n${el.example}`,
        ...at,
      });
    }
    const count = elements.length - wrong.length;
    if (el.childCount && (count < el.childCount.min || count > el.childCount.max)) {
      diagnostics.push({
        severity: 'error',
        rule: 'children',
        message: `<${name}> has ${count} <${el.children[0]}> children; it needs ${el.childCount.min} to ${el.childCount.max}`,
        hint: name === 'Columns' ? 'Use 2 to 4 columns. For one column, delete <Columns>.' : `Add or delete <${el.children[0]}> elements.`,
        line,
        column,
      });
    }
    if (name === 'Columns' && typeof attrs.widths === 'string') {
      const parts = attrs.widths.split(':').length;
      if (parts !== count && count >= 2)
        diagnostics.push({
          severity: 'error',
          rule: 'attributes',
          message: `widths="${attrs.widths}" has ${parts} parts, but <Columns> has ${count} columns`,
          hint: 'Write one number per column, for example widths="2:1" for two columns.',
          line,
          column,
        });
    }
  }
  if (el.body === 'none' && node.children.some((c) => !(c.type === 'text' && c.value.trim() === ''))) {
    diagnostics.push({
      severity: 'error',
      rule: 'body',
      message: `<${name}> takes no content`,
      hint: `Write it self-closing: <${name} … />.`,
      line,
      column,
    });
  }
  if (el.body === 'required' && node.children.length === 0 && !el.children) {
    diagnostics.push({ severity: 'warning', rule: 'body', message: `<${name}> is empty`, hint: `Put content between <${name}> and </${name}>.`, line, column });
  }

  const valid = !diagnostics.some((d) => d.severity === 'error');
  ctx.components.set(node, { name, valid, known: true, attrs });
  ctx.diagnostics.push(...diagnostics);

  if (name === 'Ref') {
    const block: SourceBlock = {
      type: 'ref',
      element: el,
      node,
      attrs,
      body: '',
      valid,
      diagnostics,
      id: '',
      slide: 0,
      line,
      column,
      source: sourceOf(node, ctx),
    };
    const extra: Diagnostic[] = [];
    checkBlockCombinations('ref', attrs, (d) => extra.push({ line, column, ...d }));
    if (extra.length) {
      block.diagnostics.push(...extra);
      block.valid = false;
      ctx.diagnostics.push(...extra);
    }
    ctx.blocks.push(block);
    ctx.blockByNode.set(node, block);
  }
}

// ---------- other rules ----------

function checkSlideBreak(node: Heading, ctx: Ctx): void {
  const end = node.position?.end.line;
  const start = node.position?.start.line;
  if (!end || !start || end === start) return;
  const last = ctx.lines[end - 1] ?? '';
  if (/^\s*-{3,}\s*$/.test(last)) {
    ctx.diagnostics.push({
      severity: 'error',
      rule: 'slide-break',
      message: 'This --- line has no empty line before it, so it makes the line above a heading, not a slide break',
      hint: 'Add an empty line before and after ---. For a heading, use ## at the start of the line.',
      line: end,
      column: 1,
    });
  }
}

function checkEsmText(node: Paragraph, ancestors: string[], ctx: Ctx): void {
  if (ancestors.length) return;
  const first = node.children[0];
  if (first?.type === 'text' && /^(import|export)\s/.test(first.value)) {
    const { line, column } = pos(node);
    ctx.diagnostics.push({
      severity: 'warning',
      rule: 'esm-text',
      message: 'This paragraph starts with "import" or "export". Codestage shows it as text; it does not run it',
      hint: 'Codestage does not support import or export. Put code in a snippet, for example ```python.',
      line,
      column,
    });
  }
}

function checkDuplicateIds(ctx: Ctx): void {
  const seen = new Map<string, SourceBlock>();
  for (const b of ctx.blocks) {
    if (!b.explicitId) continue;
    const first = seen.get(b.explicitId);
    if (first) {
      const d: Diagnostic = {
        severity: 'error',
        rule: 'duplicate-id',
        message: `The block ID "${b.explicitId}" is already used on line ${first.line}`,
        hint: 'Give each block a unique id, or delete the id attribute.',
        line: b.line,
        column: b.column,
      };
      b.diagnostics.push(d);
      b.valid = false;
      ctx.diagnostics.push(d);
    } else seen.set(b.explicitId, b);
  }
}

function sourceOf(node: Nodes, ctx: Ctx): string {
  const s = node.position?.start.line;
  const e = node.position?.end.line;
  if (!s || !e) return '';
  return ctx.lines.slice(s - 1, e).join('\n');
}

/** The closest name by edit distance, if it is close enough to be a likely typo. */
export function closest(name: string, names: readonly string[]): string | undefined {
  let best: string | undefined;
  let bestD = Infinity;
  for (const n of names) {
    const d = editDistance(name.toLowerCase(), n.toLowerCase());
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return bestD <= Math.max(2, Math.floor(name.length / 3)) ? best : undefined;
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
}
