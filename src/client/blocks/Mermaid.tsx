// Mermaid diagrams, loaded on first use (EL-MMD-1, EL-MMD-3, A-15).
import { useEffect, useId, useRef, useState } from 'react';
import type { MermaidBlock } from '../../shared/model';
import { useStore } from '../app/store';
import { Frame } from './Frame';
import { PanZoom } from '../components/PanZoom';
import type MermaidModule from 'mermaid';

type MermaidApi = typeof MermaidModule;
let mermaidPromise: Promise<MermaidApi> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function loadMermaid(): Promise<MermaidApi> {
  mermaidPromise ??= import('mermaid').then((m) => m.default);
  return mermaidPromise;
}

export default function MermaidView({ block }: { block: MermaidBlock }) {
  const theme = useStore((s) => s.theme);
  const full = useStore((s) => s.fullscreen === block.id);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rawId = useId();
  const counter = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const id = `mmd-${rawId.replace(/[^a-zA-Z0-9]/g, '')}-${counter.current++}`;
    // Mermaid keeps global state; render one diagram at a time.
    queue = queue.then(async () => {
      try {
        const mermaid = await loadMermaid();
        mermaid.initialize({
          startOnLoad: false,
          theme: theme === 'dark' ? 'dark' : 'default',
          securityLevel: 'strict',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        });
        const { svg } = await mermaid.render(id, block.source);
        if (!cancelled) {
          setSvg(svg);
          setError(null);
        }
      } catch (e) {
        document.getElementById(id)?.remove();
        document.getElementById(`d${id}`)?.remove();
        if (!cancelled) {
          setError(String((e as Error)?.message ?? e));
          setSvg(null);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [block.source, theme, rawId]);

  return (
    <Frame id={block.id} kind="mermaid" title={block.title ?? <span className="cs-muted">diagram</span>}>
      {error ? (
        <div className="cs-mermaid-error" role="alert">
          <div className="cs-diag cs-diag-error">The diagram failed to render: {error}</div>
          <pre className="cs-source">{block.source}</pre>
        </div>
      ) : svg ? (
        full ? (
          <PanZoom>
            <div className="cs-mermaid" dangerouslySetInnerHTML={{ __html: svg }} />
          </PanZoom>
        ) : (
          <div className="cs-mermaid" dangerouslySetInnerHTML={{ __html: svg }} />
        )
      ) : (
        <div className="cs-loading">Drawing diagram…</div>
      )}
    </Frame>
  );
}
