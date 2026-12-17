// codestage rehearse (REH-7, REH-8, REH-9, CLI-5): checks, setup, each run block in file order, recordings, report.
import { existsSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { stripAnsi } from '../shared/classify';
import type { RecordingChunk } from '../shared/model';
import { buildDocument } from '../server/pipeline';
import { makeRecording, passed } from '../server/recordings/record';
import { RecordingStore } from '../server/recordings/store';
import type { RunSpec } from '../server/resolvers/context';
import { buildEnv, readEnvFile, secretValues } from '../server/runner/env';
import { Masker } from '../server/runner/masker';
import { startRun, stopAllRuns } from '../server/runner/runner';
import { runSetup } from '../server/runner/setup';
import { formatDiagnostic } from './check';

export interface RehearseFlags {
  only?: string;
  setup?: boolean; // commander: --no-setup sets false
  json?: boolean;
}

type Result = 'pass' | 'fail' | 'timed out';

interface Row {
  id: string;
  slide: number;
  command: string;
  result: Result;
  exitCode: number | null;
  durationMs: number;
  recorded: boolean;
  error?: string;
  /** Last lines of the output of a failed run. */
  tail?: string[];
}

function seconds(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

function pad(s: string, n: number): string {
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}

export async function runRehearse(file: string, flags: RehearseFlags): Promise<number> {
  const abs = resolve(file);
  if (!existsSync(abs)) {
    process.stderr.write(`codestage: file not found: ${file}\n`);
    return 1;
  }
  const json = !!flags.json;
  const say = (text: string) => {
    if (!json) process.stdout.write(text);
  };
  const shown = relative(process.cwd(), abs) || abs;

  // 1 The checks of codestage check (REH-7).
  const build = await buildDocument(abs, {});
  const { doc, fm } = build;
  const errors = doc.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) {
    if (json) {
      process.stdout.write(JSON.stringify({ file: abs, ok: false, stage: 'check', diagnostics: doc.diagnostics }, null, 2) + '\n');
    } else {
      for (const d of doc.diagnostics) say(formatDiagnostic(shown, d) + '\n');
      say(`\n${shown}: ${errors.length} error${errors.length === 1 ? '' : 's'}. Rehearse stops before it runs anything.\n`);
    }
    return 1;
  }

  // Run blocks in file order.
  const lineOf = (id: string) => doc.blocks[id]?.line ?? 0;
  let specs: RunSpec[] = [...build.runs.values()].sort((a, b) => lineOf(a.blockId) - lineOf(b.blockId));
  if (flags.only) {
    specs = specs.filter((s) => s.blockId === flags.only);
    if (!specs.length) {
      const ids = [...build.runs.keys()].join(', ') || 'none';
      process.stderr.write(`codestage: no run block with ID "${flags.only}". Run blocks: ${ids}\n`);
      return 1;
    }
  }
  const terminals = [...build.terminals.values()].sort((a, b) => lineOf(a.blockId) - lineOf(b.blockId));

  const onSignal = () => {
    stopAllRuns();
    process.exit(130);
  };
  process.once('SIGINT', onSignal);

  try {
    // 2 Setup commands (REH-8). A failure stops the rehearsal.
    if (flags.setup !== false && fm.setup.length) {
      say(`Setup: ${fm.setup.length} command${fm.setup.length === 1 ? '' : 's'}\n`);
      const r = await runSetup(build, { onCommand: (c) => say(`  $ ${c}\n`) });
      if (!r.ok) {
        const last = r.results[r.results.length - 1];
        if (json) {
          process.stdout.write(JSON.stringify({ file: abs, ok: false, stage: 'setup', error: r.error }, null, 2) + '\n');
        } else {
          say(`  Setup failed: ${r.error}\n`);
          if (last) say(`  The command ran for ${seconds(last.result.durationMs)}.\n`);
          say('Rehearse stops: the run blocks need the state that setup prepares.\n');
        }
        return 1;
      }
    }

    // 3 Each run block with its original command.
    const store = new RecordingStore(abs);
    const env = readEnvFile(doc.root, fm.envFile);
    const masker = new Masker(secretValues(fm, env.vars), fm.mask);
    const rows: Row[] = [];
    for (const spec of specs) {
      say(`\n▶ ${spec.blockId} (slide ${spec.slide})\n  $ ${spec.command.split('\n').join('\n    ')}\n`);
      const chunks: RecordingChunk[] = [];
      const run = startRun(
        { command: spec.command, cwd: spec.cwd, shell: fm.shell, env: buildEnv({ fm, root: doc.root, envFileVars: env.vars }), timeoutSec: spec.timeoutSec, masker },
        { onOutput: (stream, data, _seq, t) => chunks.push({ t, s: stream === 'stdout' ? 'o' : 'e', d: data }) },
      );
      const r = await run.done;
      const ok = passed(spec, r);
      let recorded = false;
      if (ok) {
        store.save(makeRecording(spec, r, chunks, 'rehearse', doc.root));
        recorded = true;
      }
      const row: Row = {
        id: spec.blockId,
        slide: spec.slide,
        command: spec.command,
        result: r.timedOut ? 'timed out' : ok ? 'pass' : 'fail',
        exitCode: r.exitCode,
        durationMs: r.durationMs,
        recorded,
      };
      if (r.error) row.error = r.error;
      if (!ok) {
        const text = stripAnsi(chunks.map((c) => c.d).join(''));
        row.tail = text.split('\n').filter(Boolean).slice(-12);
      }
      rows.push(row);
      const why = r.timedOut
        ? `timed out after ${spec.timeoutSec} s`
        : r.error
          ? r.error
          : `exit ${r.exitCode ?? r.signal}${!ok && spec.expect !== 0 ? `, expected ${spec.expect}` : ''}`;
      say(`  ${row.result.toUpperCase()} · ${why} · ${seconds(r.durationMs)}${recorded ? ' · recorded' : ''}\n`);
      if (row.tail?.length) say(row.tail.map((l) => `  │ ${l}`).join('\n') + '\n');
    }

    // Recordings whose key matches no current block (A-13). Only after a full rehearsal.
    const removed = flags.only ? [] : store.prune(new Set([...build.runs.values()].map((s) => s.recordingKey)));

    // 4 Report (REH-9).
    const allPass = rows.every((r) => r.result === 'pass');
    if (json) {
      process.stdout.write(
        JSON.stringify(
          {
            file: abs,
            ok: allPass,
            runs: rows,
            manual: terminals.map((t) => ({ id: t.blockId, kind: 'terminal' })),
            removedRecordings: removed,
            recordings: store.dir,
            warnings: doc.diagnostics.filter((d) => d.severity === 'warning'),
          },
          null,
          2,
        ) + '\n',
      );
    } else {
      const w = Math.max(2, ...rows.map((r) => r.id.length));
      say(`\n${pad('ID', w)}  Slide  Result     Exit  Duration\n`);
      for (const r of rows) {
        say(`${pad(r.id, w)}  ${pad(String(r.slide), 5)}  ${pad(r.result, 9)}  ${pad(r.exitCode === null ? '-' : String(r.exitCode), 4)}  ${seconds(r.durationMs)}\n`);
      }
      if (!rows.length) say('No run blocks.\n');
      if (terminals.length) {
        say(`\nManual steps: ${terminals.length} terminal block${terminals.length === 1 ? '' : 's'} (${terminals.map((t) => t.blockId).join(', ')}). Rehearse does not run terminals.\n`);
      }
      if (removed.length) say(`Removed ${removed.length} unused recording${removed.length === 1 ? '' : 's'}.\n`);
      const passedCount = rows.filter((r) => r.result === 'pass').length;
      say(`\n${shown}: ${passedCount} of ${rows.length} run${rows.length === 1 ? '' : 's'} passed. Recordings: ${relative(process.cwd(), store.dir) || store.dir}\n`);
    }
    return allPass ? 0 : 1;
  } finally {
    process.removeListener('SIGINT', onSignal);
  }
}
