import type { Code, Image, Nodes, Parents } from 'mdast';
import type { MdxJsxFlowElement, MdxJsxTextElement } from 'mdast-util-mdx-jsx';
import type { Diagnostic } from '../../shared/model';
import type { AttrValue, ElementDef } from '../../shared/registry';

export type JsxElement = MdxJsxFlowElement | MdxJsxTextElement;

export type SourceBlockType = 'snippet' | 'code' | 'diff' | 'mermaid' | 'run' | 'terminal' | 'output' | 'ref' | 'image';

/** One block found in the source: a fenced block, or an inline Ref. */
export interface SourceBlock {
  type: SourceBlockType;
  element: ElementDef;
  node: Code | JsxElement | Image;
  /** Validated attribute values; on failure, the raw values that could be read. */
  attrs: Record<string, AttrValue>;
  /** Snippet language as written. */
  lang?: string;
  body: string;
  valid: boolean;
  diagnostics: Diagnostic[];
  explicitId?: string;
  id: string;
  slide: number;
  line: number;
  column: number;
  /** The source text of the block, for error blocks. */
  source: string;
}

/** A component in the source and its validated attributes. */
export interface SourceComponent {
  name: string;
  valid: boolean;
  known: boolean;
  attrs: Record<string, AttrValue>;
}

export interface ValidationResult {
  blocks: SourceBlock[];
  blockByNode: Map<Nodes, SourceBlock>;
  components: Map<Nodes, SourceComponent>;
  diagnostics: Diagnostic[];
}

export function isJsx(node: Nodes | { type: string }): node is JsxElement {
  return node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';
}

export function hasChildren(node: Nodes): node is Parents {
  return 'children' in node && Array.isArray((node as Parents).children);
}
