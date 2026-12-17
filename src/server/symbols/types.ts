export type SymbolResult =
  | { ok: true; start: number; end: number; warning?: string }
  | { ok: false; message: string; names: string[] };
