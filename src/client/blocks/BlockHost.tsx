// Selects the component by block type; each block renders inside an error boundary (NFR-11).
import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { Block } from '../../shared/model';
import { useStore } from '../app/store';
import { CodeBlockView, SnippetView } from './Code';
import { ErrorBlockView } from './ErrorBlock';
import { CodeLines } from './CodeLines';
import { ImageView } from './Image';
import { useSlide } from '../render/context';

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
    case 'image':
      return <ImageView block={block} />;
    case 'error':
      return <ErrorBlockView block={block} />;
    default: {
      const r = extra[block.type];
      return r ? r(block) : <div className="cs-block-error">Block type “{block.type}” has no view in this version.</div>;
    }
  }
}

/** A light stand-in for the overview: no diagram, no run, no shell (UI-6). */
function preview(block: Block): ReactNode {
  const head = (kind: string, text?: string) => (
    <div className={`cs-preview-block cs-preview-${block.type}`}>
      <span className="cs-preview-kind">{kind}</span> {text}
    </div>
  );
  switch (block.type) {
    case 'snippet':
    case 'code':
      return <CodeLines lines={block.lines.slice(0, 12)} numbers={false} />;
    case 'mermaid':
      return head('Diagram', block.title);
    case 'run':
      return head('$', block.command.split('\n')[0]);
    case 'terminal':
      return head('Terminal', block.title);
    case 'diff':
      return head('Diff', `${block.files.length} file${block.files.length === 1 ? '' : 's'}`);
    case 'output':
      return head('Output', block.title);
    case 'image':
      return <img className="cs-preview-image" src={block.src} alt={block.alt} />;
    case 'error':
      return head('Error', block.diagnostics[0]?.message);
    default:
      return null;
  }
}

export function BlockHost({ id }: { id?: string }) {
  const block = useStore((s) => (id ? s.doc?.blocks[id] : undefined));
  const { mode } = useSlide();
  if (!block) return <div className="cs-block-error">Unknown block {id}</div>;
  if (mode === 'preview') return preview(block);
  return (
    <Boundary key={`${id}`} id={block.id}>
      {view(block)}
    </Boundary>
  );
}
