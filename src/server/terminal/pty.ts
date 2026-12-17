// Optional node-pty (D-7, A-11, NFR-10): loaded once in a try block. Nothing else depends on it.
import { chmodSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type * as NodePty from 'node-pty';

export const NOT_AVAILABLE = 'Terminal is not available on this machine';

export interface PtyLoad {
  available: boolean;
  reason?: string;
  pty?: typeof NodePty;
}

let loaded: Promise<PtyLoad> | null = null;

/**
 * node-pty 1.1.0 ships spawn-helper without the execute permission on macOS.
 * Setting it needs no administrator rights: the file belongs to the user (NFR-5).
 */
function fixSpawnHelper(): void {
  if (process.platform !== 'darwin') return;
  try {
    const require = createRequire(import.meta.url);
    const base = join(dirname(require.resolve('node-pty/package.json')), 'prebuilds');
    for (const dir of readdirSync(base)) {
      if (!dir.startsWith('darwin-')) continue;
      const helper = join(base, dir, 'spawn-helper');
      if (existsSync(helper) && (statSync(helper).mode & 0o111) === 0) chmodSync(helper, 0o755);
    }
  } catch {
    // The load below reports the real problem.
  }
}

export function loadPty(): Promise<PtyLoad> {
  if (process.env.CODESTAGE_NO_PTY === '1') {
    // Tests and users can turn the terminal off, as on a machine without node-pty.
    return Promise.resolve({ available: false, reason: `${NOT_AVAILABLE} (CODESTAGE_NO_PTY=1)` });
  }
  loaded ??= (async () => {
    fixSpawnHelper();
    try {
      // CommonJS module: the functions are on the namespace or on its default export.
      const mod = (await import('node-pty')) as Partial<typeof NodePty> & { default?: typeof NodePty };
      const pty = typeof mod.spawn === 'function' ? (mod as typeof NodePty) : mod.default!;
      return { available: true, pty };
    } catch (e) {
      const first = String((e as Error).message ?? e).split('\n')[0];
      return { available: false, reason: `${NOT_AVAILABLE}: ${first}` };
    }
  })();
  return loaded;
}
