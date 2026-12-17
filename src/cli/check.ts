// codestage check (CLI-4): validate the demo file and all its references without running a command.
import { existsSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import type { Diagnostic } from '../shared/model';
import { buildDocument } from '../server/pipeline';

export function formatDiagnostic(file: string, d: Diagnostic): string {
  const where = `${file}:${d.line}:${d.column}`;
  const lines = [`${where}: ${d.severity}: ${d.message} [${d.rule}]`];
  if (d.hint) lines.push(...d.hint.split('\n').map((l, i) => (i === 0 ? `  hint: ${l}` : `        ${l}`)));
  return lines.join('\n');
}

export async function runCheck(file: string, flags: { json?: boolean }): Promise<number> {
  const abs = resolve(file);
  if (!existsSync(abs)) {
    process.stderr.write(`codestage: file not found: ${file}\n`);
    return 1;
  }
  const { doc } = await buildDocument(abs, {});
  const errors = doc.diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = doc.diagnostics.length - errors;
  if (flags.json) {
    process.stdout.write(
      JSON.stringify({ file: abs, root: doc.root, slides: doc.slides.length, errors, warnings, diagnostics: doc.diagnostics }, null, 2) + '\n',
    );
  } else {
    const shown = relative(process.cwd(), abs) || abs;
    for (const d of doc.diagnostics) process.stdout.write(formatDiagnostic(shown, d) + '\n');
    const blocks = Object.keys(doc.blocks).length;
    process.stdout.write(
      `${errors || warnings ? '\n' : ''}${shown}: ${doc.slides.length} slide${doc.slides.length === 1 ? '' : 's'}, ${blocks} block${blocks === 1 ? '' : 's'}, ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}\n`,
    );
  }
  return errors > 0 ? 1 : 0;
}
