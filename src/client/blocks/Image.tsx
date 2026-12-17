// Images (EL-IMG-4): a framed block when the image stands alone, inline in a sentence.
import type { ImageBlock } from '../../shared/model';
import { useStore } from '../app/store';
import { PanZoom } from '../components/PanZoom';
import { Frame } from './Frame';

export function ImageView({ block }: { block: ImageBlock }) {
  const full = useStore((s) => s.fullscreen === block.id);
  const title = block.title || block.alt || block.file || 'image';
  const img = <img className="cs-image" src={block.src} alt={block.alt} draggable={false} />;
  return (
    <Frame
      id={block.id}
      kind="image"
      title={title}
      actions={
        block.editorUrl ? (
          <a className="cs-icon-btn" href={block.editorUrl} title={`Open ${block.file} in the editor`}>
            ↗
          </a>
        ) : null
      }
    >
      {full ? <PanZoom>{img}</PanZoom> : <div className="cs-image-box">{img}</div>}
    </Frame>
  );
}

/** An image inside a sentence: as high as the text. */
export function InlineImage({ id }: { id?: string }) {
  const block = useStore((s) => (id ? s.doc?.blocks[id] : undefined));
  if (!block) return null;
  if (block.type === 'error') {
    return (
      <span className="cs-invalid" title={block.diagnostics.map((d) => d.message).join('\n')}>
        ⚠ image
      </span>
    );
  }
  if (block.type !== 'image') return null;
  return <img className="cs-image-inline" src={block.src} alt={block.alt} title={block.title} />;
}
