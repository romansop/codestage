// Element registry types (docs/ARCHITECTURE.md A-5).

export type AttrType = 'text' | 'path' | 'flag' | 'integer' | 'lines' | 'enum' | 'id' | 'ratio';

export interface AttrDef {
  type: AttrType;
  description: string;
  required?: boolean;
  /** Default value as the reference shows it. */
  default?: string;
  /** Allowed values for `enum`. */
  values?: readonly string[];
  min?: number;
  max?: number;
}

export interface ElementDef {
  name: string;
  /** markdown: written in Markdown syntax, not as a fence or a tag (the image). */
  kind: 'block' | 'component' | 'markdown';
  summary: string;
  /** Syntax line for a markdown element; blocks and components build theirs from the attributes. */
  syntax?: string;
  /** Requirement IDs of docs/SPECIFICATION.md. */
  spec: readonly string[];
  attributes: Record<string, AttrDef>;
  /** For a block: the fenced body. For a component: its content. */
  body: 'none' | 'optional' | 'required';
  bodyDescription?: string;
  /** Valid child components. When set, no other content is valid. */
  children?: readonly string[];
  childCount?: { min: number; max: number };
  /** Valid parent components. When set, the element is valid only inside one of them. */
  parents?: readonly string[];
  inline?: boolean;
  /** Extra rules for the reference text. */
  rules?: readonly string[];
  example: string;
}
