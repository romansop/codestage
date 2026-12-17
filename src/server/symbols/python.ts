// Python symbol lookup with tree-sitter compiled to WebAssembly (D-9, EL-CODE-7).
import { createRequire } from 'node:module';
import { Language, Parser, type Node } from 'web-tree-sitter';
import type { SymbolResult } from './types';

const require = createRequire(import.meta.url);
let parserPromise: Promise<Parser> | null = null;

function getParser(): Promise<Parser> {
  parserPromise ??= (async () => {
    await Parser.init();
    const lang = await Language.load(require.resolve('tree-sitter-python/tree-sitter-python.wasm'));
    const parser = new Parser();
    parser.setLanguage(lang);
    return parser;
  })();
  return parserPromise;
}

interface Def {
  name: string;
  outer: Node;
  def: Node;
}

function definitions(container: Node): Def[] {
  const body = container.type === 'module' ? container : container.childForFieldName('body');
  if (!body) return [];
  const out: Def[] = [];
  for (const ch of body.namedChildren) {
    if (!ch) continue;
    let def: Node | null = ch;
    if (ch.type === 'decorated_definition') def = ch.childForFieldName('definition');
    if (def && (def.type === 'class_definition' || def.type === 'function_definition')) {
      const name = def.childForFieldName('name')?.text;
      if (name) out.push({ name, outer: ch, def });
    }
  }
  return out;
}

function allNames(container: Node, prefix: string, out: string[], depth = 0): void {
  if (depth > 6) return;
  for (const d of definitions(container)) {
    const full = prefix ? `${prefix}.${d.name}` : d.name;
    out.push(full);
    if (d.def.type === 'class_definition') allNames(d.def, full, out, depth + 1);
  }
}

export async function findPythonSymbol(text: string, symbol: string): Promise<SymbolResult> {
  const parser = await getParser();
  const tree = parser.parse(text);
  if (!tree) return { ok: false, message: 'The Python file could not be parsed', names: [] };
  try {
    const path = symbol.split('.').map((s) => s.trim());
    let container: Node = tree.rootNode;
    for (let i = 0; i < path.length; i++) {
      const found = definitions(container).find((d) => d.name === path[i]);
      if (!found) {
        const names: string[] = [];
        allNames(tree.rootNode, '', names);
        return { ok: false, message: `Symbol "${symbol}" not found`, names };
      }
      if (i === path.length - 1) {
        // A decorated definition starts at its first decorator (EL-CODE-7).
        return { ok: true, start: found.outer.startPosition.row + 1, end: found.outer.endPosition.row + 1 };
      }
      container = found.def;
    }
    return { ok: false, message: `Symbol "${symbol}" not found`, names: [] };
  } finally {
    tree.delete();
  }
}
