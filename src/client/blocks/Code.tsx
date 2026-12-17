import type { CodeBlock, SnippetBlock } from '../../shared/model';
import { CodeLines } from './CodeLines';
import { Frame } from './Frame';
import { CopyButton } from '../components/CopyButton';

export function SnippetView({ block }: { block: SnippetBlock }) {
  const text = block.lines.map((l) => l.tokens.map((t) => t.c).join('')).join('\n');
  return (
    <Frame
      id={block.id}
      kind="snippet"
      title={block.title ?? <span className="cs-muted">{block.lang}</span>}
      actions={<CopyButton text={text} />}
    >
      <CodeLines lines={block.lines} numbers={block.numbers} />
    </Frame>
  );
}

export function CodeBlockView({ block }: { block: CodeBlock }) {
  const range = `${block.startLine}–${block.endLine}`;
  return (
    <Frame
      id={block.id}
      kind="code"
      title={
        <>
          <span className="cs-path">{block.title}</span>
          {block.symbol ? <span className="cs-badge">{block.symbol}</span> : null}
          {block.title.includes(':') ? null : <span className="cs-muted"> lines {range}</span>}
        </>
      }
      actions={
        <a className="cs-icon-btn" href={block.editorUrl} title="Open in the editor">
          ↗
        </a>
      }
    >
      <CodeLines lines={block.lines} />
    </Frame>
  );
}
