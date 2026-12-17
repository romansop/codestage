// Images (EL-IMG-1 … 5): validation, resolution to data: URLs, block or inline placement.
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Root, Element } from 'hast';
import { buildDocument } from '../../src/server/pipeline';
import type { ImageBlock } from '../../src/shared/model';

// A PNG of 1 × 1 pixel.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

function project(demo: string, files: Record<string, Buffer | string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-img-'));
  mkdirSync(join(dir, '.git'));
  for (const [name, data] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), data);
  }
  const file = join(dir, 'demo.mdx');
  writeFileSync(file, demo);
  return file;
}

function tags(tree: Root): { tag: string; id?: string }[] {
  const out: { tag: string; id?: string }[] = [];
  const walk = (n: Root | Element) => {
    for (const c of n.children) {
      if (c.type !== 'element') continue;
      out.push({ tag: c.tagName, id: c.properties?.id as string | undefined });
      walk(c);
    }
  };
  walk(tree);
  return out;
}

const rules = (doc: { diagnostics: { rule: string; severity: string }[] }) => doc.diagnostics.map((d) => `${d.severity}:${d.rule}`);

describe('images', () => {
  it('an image alone in its paragraph is a block with a data: URL; the file is watched', async () => {
    const file = project('# Shot\n\n![The report](docs/shot.png "Import report")\n', { 'docs/shot.png': PNG });
    const { doc, watch } = await buildDocument(file);
    expect(doc.diagnostics).toEqual([]);
    const block = doc.blocks['s1-image1'] as ImageBlock;
    expect(block).toMatchObject({ type: 'image', file: 'docs/shot.png', alt: 'The report', title: 'Import report', inline: false, bytes: PNG.length });
    expect(block.src).toBe(`data:image/png;base64,${PNG.toString('base64')}`);
    expect(block.editorUrl).toContain('docs/shot.png');
    // The paragraph is replaced by the block: no <p> around it.
    expect(tags(doc.slides[0]!.content)).toEqual([{ tag: 'h1' }, { tag: 'cs-block', id: 's1-image1' }]);
    expect([...watch].some((w) => w.endsWith(join('docs', 'shot.png')))).toBe(true);
  });

  it('an image in a sentence stays inline; SVG gets its type; spaces in the path work', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>';
    const file = project('# Icons\n\nPress ![sync](<icons/sync icon.svg>) to start.\n', { 'icons/sync icon.svg': svg });
    const { doc } = await buildDocument(file);
    expect(doc.diagnostics).toEqual([]);
    const block = doc.blocks['s1-image1'] as ImageBlock;
    expect(block.inline).toBe(true);
    expect(block.src.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(tags(doc.slides[0]!.content)).toEqual([{ tag: 'h1' }, { tag: 'p' }, { tag: 'cs-image', id: 's1-image1' }]);
  });

  it('reports a missing file, a path outside the root, a wrong type, a remote address, and a reference image', async () => {
    const file = project(
      [
        '# Bad',
        '',
        '![a](missing.png)',
        '',
        '![b](../outside.png)',
        '',
        '![c](notes.txt)',
        '',
        '![d](https://example.com/x.png)',
        '',
        '![e][logo]',
        '',
        '[logo]: logo.png',
        '',
      ].join('\n'),
      { 'notes.txt': 'x', 'logo.png': PNG },
    );
    const { doc } = await buildDocument(file);
    expect(rules(doc)).toEqual(['error:file', 'error:file', 'error:image-type', 'error:image-remote', 'error:image-reference']);
    expect(doc.diagnostics.find((d) => d.rule === 'image-remote')?.hint).toContain('Save the picture in the project');
    // Each failed image is an error block; the slide still renders (NFR-11).
    expect(Object.values(doc.blocks).filter((b) => b.type === 'error')).toHaveLength(4);
    // The address of the reference image never reaches the page.
    expect(JSON.stringify(doc.slides[0]!.content)).not.toContain('logo.png');
  });

  it('warns for a missing alt text and for a file over 2 MB; refuses a file over 10 MB', async () => {
    const big = Buffer.alloc(2 * 1024 * 1024 + 10, 1);
    const huge = Buffer.alloc(10 * 1024 * 1024 + 10, 1);
    const file = project('# Size\n\n![](a.png)\n\n![big](big.png)\n\n![huge](huge.png)\n', { 'a.png': PNG, 'big.png': big, 'huge.png': huge });
    const { doc } = await buildDocument(file);
    expect(rules(doc)).toEqual(['warning:image-alt', 'warning:image-size', 'error:image-size']);
    expect(doc.blocks['s1-image2']?.type).toBe('image');
    expect(doc.blocks['s1-image3']?.type).toBe('error');
  });

  it('accepts a data: address of a picture, and refuses another data: type', async () => {
    const file = project(`# Data\n\n![dot](data:image/png;base64,${PNG.toString('base64')})\n\n![x](data:text/html;base64,PGI+)\n`);
    const { doc } = await buildDocument(file);
    expect(rules(doc)).toEqual(['error:image-type']);
    expect((doc.blocks['s1-image1'] as ImageBlock).src.startsWith('data:image/png;base64,')).toBe(true);
  });
});
