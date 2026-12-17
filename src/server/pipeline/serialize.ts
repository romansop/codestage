// Step 5: serialize (A-6). Markdown to an HTML tree; blocks become <cs-block id>; components become <cs-*>.
import { defaultHandlers, toHast, type Handler, type State } from 'mdast-util-to-hast';
import type { Element, ElementContent, Root as HastRoot } from 'hast';
import type { Nodes, Paragraph, Root, RootContent } from 'mdast';
import { HTML_TAGS } from '../../shared/registry';
import type { JsxElement, ValidationResult } from './types';
import type { SourceSlide } from './slides';
import { imagesAlone } from './validate';

function el(tagName: string, properties: Element['properties'], children: ElementContent[] = []): Element {
  return { type: 'element', tagName, properties, children };
}

export function slideToHast(nodes: RootContent[], slide: SourceSlide, validation: ValidationResult): HastRoot {
  const blockHandler: Handler = (_state: State, node: Nodes) => {
    const block = validation.blockByNode.get(node);
    return el('cs-block', { id: block?.id ?? '' });
  };
  const jsxHandler: Handler = (state: State, node: Nodes) => {
    const n = node as unknown as JsxElement;
    const block = validation.blockByNode.get(node);
    if (block) return el('cs-ref', { id: block.id });
    const comp = validation.components.get(node);
    const name = n.name ?? '';
    const children = state.all(node as never) as ElementContent[];
    if ((HTML_TAGS as readonly string[]).includes(name)) return el(name, {}, children);
    if (!comp || !comp.known) return el('cs-invalid', { name }, children);
    const props: Element['properties'] = {};
    for (const [k, v] of Object.entries(comp.attrs)) props[k] = v;
    if (name === 'Step') props.index = slide.stepIndex.get(node) ?? 0;
    return el(`cs-${name.toLowerCase()}`, props, children);
  };
  // An image alone in its paragraph is a block; an image in a sentence stays inline (EL-IMG-4).
  const imageHandler: Handler = (_state: State, node: Nodes) => {
    const block = validation.blockByNode.get(node);
    return el('cs-image', { id: block?.id ?? '' });
  };
  const paragraphHandler: Handler = (state: State, node: Nodes) => {
    const p = node as Paragraph;
    if (!imagesAlone(p)) return defaultHandlers.paragraph(state, p);
    const out: Element[] = [];
    for (const c of p.children) {
      if (c.type !== 'image') continue;
      out.push(el('cs-block', { id: validation.blockByNode.get(c)?.id ?? '' }));
    }
    return out;
  };
  const root: Root = { type: 'root', children: nodes };
  const hast = toHast(root, {
    handlers: {
      code: blockHandler,
      mdxJsxFlowElement: jsxHandler,
      mdxJsxTextElement: jsxHandler,
      image: imageHandler,
      // A reference-style image is an error (EL-IMG-1); its address never reaches the page.
      imageReference: () => undefined,
      paragraph: paragraphHandler,
    },
    allowDangerousHtml: false,
  }) as HastRoot;
  stripPositions(hast);
  return hast;
}

/** Positions make the JSON larger and the browser does not need them. */
function stripPositions(node: { position?: unknown; children?: unknown[] }): void {
  delete node.position;
  if (Array.isArray(node.children)) for (const c of node.children) stripPositions(c as { position?: unknown });
}
