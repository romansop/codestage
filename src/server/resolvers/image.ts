// Images (EL-IMG-1 … 5): read the picture and put it into the document as a data: URL.
// The browser never asks the server for a project file (D-3, SEC-6).
import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import type { ImageBlock } from '../../shared/model';
import type { SourceBlock } from '../pipeline/types';
import { IMAGE_TYPES } from '../pipeline/validate';
import { type ResolveContext, type Resolved, checkProjectFile, diag, editorUrl, errorBlock, str } from './context';

export const IMAGE_WARN_BYTES = 2 * 1024 * 1024;
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

const MB = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

export async function resolveImage(src: SourceBlock, ctx: ResolveContext): Promise<Resolved> {
  const url = str(src.attrs.file) ?? '';
  const alt = str(src.attrs.alt) ?? '';
  const title = str(src.attrs.title);
  const inline = src.attrs.inline === true;
  const base = { type: 'image' as const, id: src.id, alt, ...(title ? { title } : {}), inline, line: src.line };

  if (/^data:/i.test(url)) {
    const block: ImageBlock = { ...base, file: '', src: url, bytes: url.length };
    return { block, diagnostics: src.diagnostics.map((d) => ({ ...d, blockId: src.id })) };
  }

  let path = url;
  try {
    path = decodeURI(url);
  } catch {
    // keep the text as written
  }
  const check = checkProjectFile(ctx.root, path);
  if (!check.ok) return errorBlock(src, [...src.diagnostics, diag(src, { severity: 'error', rule: 'file', message: check.message, hint: check.hint })]);
  ctx.watch.add(check.abs);

  const size = (await stat(check.abs)).size;
  if (size > IMAGE_MAX_BYTES) {
    return errorBlock(src, [
      ...src.diagnostics,
      diag(src, {
        severity: 'error',
        rule: 'image-size',
        message: `The image ${check.rel} has ${MB(size)}; the limit is ${MB(IMAGE_MAX_BYTES)}`,
        hint: 'Make the picture smaller: crop it, or save it as JPEG or WebP.',
      }),
    ]);
  }
  const diagnostics = [...src.diagnostics];
  if (size > IMAGE_WARN_BYTES)
    diagnostics.push(
      diag(src, {
        severity: 'warning',
        rule: 'image-size',
        message: `The image ${check.rel} has ${MB(size)}; pictures over ${MB(IMAGE_WARN_BYTES)} make the page slow`,
        hint: 'Crop the picture, or save it as JPEG or WebP.',
      }),
    );
  const mime = IMAGE_TYPES[extname(check.abs).toLowerCase()] ?? 'application/octet-stream';
  const data = await readFile(check.abs);
  const block: ImageBlock = {
    ...base,
    file: check.rel,
    src: `data:${mime};base64,${data.toString('base64')}`,
    bytes: size,
    editorUrl: editorUrl(ctx.editor, check.abs, 1),
  };
  return { block, diagnostics: diagnostics.map((d) => ({ ...d, blockId: src.id })) };
}
