// Step 4: resolve blocks (A-6). One resolver per block type; resolvers run in parallel.
import type { Block, Diagnostic } from '../../shared/model';
import type { SourceBlock, SourceBlockType } from './types';
import { type ResolveContext, type Resolved, errorBlock } from '../resolvers/context';
import { resolveSnippet } from '../resolvers/snippet';
import { resolveCode, resolveRef } from '../resolvers/code';
import { resolveMermaid } from '../resolvers/mermaid';
import { resolveOutput, resolveRun, resolveTerminal } from '../resolvers/run';
import { resolveDiff } from '../resolvers/diff';
import { resolveImage } from '../resolvers/image';

type Resolver = (src: SourceBlock, ctx: ResolveContext) => Promise<Resolved>;

const resolvers: Partial<Record<SourceBlockType, Resolver>> = {
  snippet: resolveSnippet,
  code: resolveCode,
  ref: resolveRef,
  mermaid: resolveMermaid,
  diff: resolveDiff,
  run: resolveRun,
  terminal: resolveTerminal,
  output: resolveOutput,
  image: resolveImage,
};

export function registerResolver(type: SourceBlockType, resolver: Resolver): void {
  resolvers[type] = resolver;
}

export async function resolveBlocks(
  blocks: SourceBlock[],
  ctx: ResolveContext,
): Promise<{ blocks: Record<string, Block>; diagnostics: Diagnostic[] }> {
  const results = await Promise.all(
    blocks.map(async (src): Promise<Resolved> => {
      // Validation errors are local: the block becomes an error block (NFR-11).
      if (!src.valid) return { ...errorBlock(src, src.diagnostics), diagnostics: [] };
      const resolver = resolvers[src.type];
      if (!resolver) {
        return errorBlock(src, [
          {
            severity: 'error',
            rule: 'not-supported',
            message: `The ${src.type} block is not supported in this version`,
            hint: 'Update Codestage.',
            line: src.line,
            column: src.column,
          },
        ]);
      }
      try {
        return await resolver(src, ctx);
      } catch (e) {
        return errorBlock(src, [
          {
            severity: 'error',
            rule: 'internal',
            message: `Internal error in the ${src.type} block: ${(e as Error).message}`,
            hint: 'This is a Codestage defect. The other blocks are not affected.',
            line: src.line,
            column: src.column,
          },
        ]);
      }
    }),
  );
  const out: Record<string, Block> = {};
  const diagnostics: Diagnostic[] = [];
  for (const r of results) {
    out[r.block.id] = r.block;
    diagnostics.push(...r.diagnostics);
  }
  return { blocks: out, diagnostics };
}
