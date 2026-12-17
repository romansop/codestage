// Selects the component by block type; each block renders inside an error boundary (NFR-11).
import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { Block } from '../../shared/model';
import { useStore } from '../app/store';
import { CodeBlockView, SnippetView } from './Code';
import { ErrorBlockView } from './ErrorBlock';

const MermaidView = lazy(() => import('./Mermaid'));

class Boundary extends Component<{ id: string; children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    if (this.state.error) {
      return (
        <div className="cs-block-error" role="alert">
          <strong>This block failed to render.</strong> {this.state.error.message}
        </div>
      );
    }
    return this.props.children;
  }
}

type Renderer = (b: Block) => ReactNode;
const extra: Record<string, Renderer> = {};

/** Later block types register their view here. */
export function registerBlockView(type: Block['type'], render: Renderer): void {
  extra[type] = render;
}

function view(block: Block): ReactNode {
  switch (block.type) {
    case 'snippet':
      return <SnippetView block={block} />;
    case 'code':
      return <CodeBlockView block={block} />;
    case 'mermaid':
      return (
        <Suspense fallback={<div className="cs-loading">Loading diagram…</div>}>
          <MermaidView block={block} />
        </Suspense>
      );
    case 'error':
      return <ErrorBlockView block={block} />;
    default: {
      const r = extra[block.type];
      return r ? r(block) : <div className="cs-block-error">Block type “{block.type}” has no view in this version.</div>;
    }
  }
}

export function BlockHost({ id }: { id?: string }) {
  const block = useStore((s) => (id ? s.doc?.blocks[id] : undefined));
  if (!block) return <div className="cs-block-error">Unknown block {id}</div>;
  return (
    <Boundary key={`${id}`} id={block.id}>
      {view(block)}
    </Boundary>
  );
}
