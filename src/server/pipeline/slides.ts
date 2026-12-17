// Step 3: split into slides (A-6, FMT-4, FMT-5, FMT-11, EL-STEP-1, EL-NOTES-1).
import type { Nodes, Root, RootContent } from 'mdast';
import type { SourceBlock, ValidationResult } from './types';
import { hasChildren, isJsx } from './types';

export interface SourceSlide {
  index: number;
  title: string;
  hasTitle: boolean;
  nodes: RootContent[];
  notes: RootContent[];
  steps: number;
  blocks: SourceBlock[];
  /** Step number of each Step node. */
  stepIndex: Map<Nodes, number>;
  line: number;
}

export function nodeText(node: Nodes): string {
  if ('value' in node && typeof node.value === 'string' && node.type !== 'code' && node.type !== 'yaml') return node.value;
  if (node.type === 'inlineCode') return node.value;
  if (isJsx(node) && node.name === 'Ref') {
    const label = node.attributes.find((a) => a.type === 'mdxJsxAttribute' && a.name === 'label');
    return label && typeof label.value === 'string' ? label.value : '';
  }
  if (hasChildren(node)) return node.children.map((c) => nodeText(c as Nodes)).join('');
  return '';
}

export function splitSlides(tree: Root, validation: ValidationResult): SourceSlide[] {
  const groups: RootContent[][] = [[]];
  for (const child of tree.children) {
    if (child.type === 'yaml') continue;
    if (child.type === 'thematicBreak') {
      groups.push([]);
      continue;
    }
    groups[groups.length - 1]!.push(child);
  }
  const slides: SourceSlide[] = [];
  for (const nodes of groups) {
    if (nodes.length === 0) continue;
    const index = slides.length + 1;
    slides.push(buildSlide(index, nodes, validation));
  }
  return slides;
}

function buildSlide(index: number, nodes: RootContent[], validation: ValidationResult): SourceSlide {
  const slide: SourceSlide = {
    index,
    title: '',
    hasTitle: false,
    nodes: [],
    notes: [],
    steps: 0,
    blocks: [],
    stepIndex: new Map(),
    line: nodes[0]?.position?.start.line ?? 1,
  };
  const counters = new Map<string, number>();

  // Move <Notes> content out of the slide, at any depth.
  const takeNotes = (list: RootContent[]): RootContent[] =>
    list.filter((n) => {
      if (isJsx(n) && n.name === 'Notes') {
        slide.notes.push(...(n.children as RootContent[]));
        return false;
      }
      if (hasChildren(n as Nodes)) {
        const parent = n as unknown as { children: RootContent[] };
        parent.children = takeNotes(parent.children);
      }
      return true;
    });
  slide.nodes = takeNotes(nodes);

  const visit = (n: Nodes, inNotes = false) => {
    if (!inNotes && !slide.hasTitle && n.type === 'heading') {
      slide.title = nodeText(n).trim();
      slide.hasTitle = slide.title !== '';
    }
    if (!inNotes && isJsx(n) && n.name === 'Step' && validation.components.get(n)?.known) {
      slide.steps += 1;
      slide.stepIndex.set(n, slide.steps);
    }
    const block = validation.blockByNode.get(n);
    if (block) {
      const k = (counters.get(block.type) ?? 0) + 1;
      counters.set(block.type, k);
      block.slide = index;
      block.id = block.explicitId ?? `s${index}-${block.type}${k}`;
      slide.blocks.push(block);
    }
    if (hasChildren(n)) for (const c of n.children) visit(c as Nodes, inNotes);
  };
  for (const n of slide.nodes) visit(n as Nodes);
  // Blocks in notes get IDs too, so that they render in the presenter window.
  for (const n of slide.notes) visit(n as Nodes, true);
  if (!slide.hasTitle) slide.title = `Slide ${index}`;
  return slide;
}
