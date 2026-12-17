// Symbol lookup: the file extension selects the lookup function (A-6, D-9, EL-CODE-3).
import { findPythonSymbol } from './python';
import { findKeyPath } from './yamlKeys';
import { findHeading } from './markdown';
import type { SymbolResult } from './types';

export type { SymbolResult } from './types';

export type SymbolKind = 'python' | 'keys' | 'markdown';

export function symbolKind(path: string): SymbolKind | null {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'py' || ext === 'pyi') return 'python';
  if (ext === 'yaml' || ext === 'yml' || ext === 'json') return 'keys';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  return null;
}

export async function findSymbol(path: string, text: string, symbol: string): Promise<SymbolResult | null> {
  switch (symbolKind(path)) {
    case 'python':
      return findPythonSymbol(text, symbol);
    case 'keys':
      return findKeyPath(text, symbol);
    case 'markdown':
      return findHeading(text, symbol);
    default:
      return null;
  }
}

/** The names closest to the wanted name first, at most `max`. */
export function rankNames(wanted: string, names: string[], max = 12): string[] {
  const w = wanted.toLowerCase();
  const last = w.split('.').pop() ?? w;
  const score = (n: string) => {
    const l = n.toLowerCase();
    if (l === w) return 0;
    if (l.endsWith('.' + last) || l === last) return 1;
    if (l.includes(last) || last.includes(l.split('.').pop() ?? '')) return 2;
    if (l.startsWith(w.split('.')[0] ?? '')) return 3;
    return 4;
  };
  return [...new Set(names)].sort((a, b) => score(a) - score(b)).slice(0, max);
}
