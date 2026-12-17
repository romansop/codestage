// Setup commands (REH-8): run in order in the project working directory; the first failure stops the list.
import type { BuildResult } from '../pipeline';
import { resolveCwd } from '../resolvers/context';
import { buildEnv, readEnvFile, secretValues } from './env';
import { Masker } from './masker';
import { type RunResult, startRun } from './runner';
import type { Stream } from '../../shared/protocol';

export interface SetupListener {
  onCommand?(command: string, index: number): void;
  onOutput?(command: string, stream: Stream, data: string, seq: number): void;
}

export interface SetupResult {
  ok: boolean;
  results: { command: string; result: RunResult }[];
  error?: string;
}

export async function runSetup(build: BuildResult, listener: SetupListener = {}, isStopped: () => boolean = () => false): Promise<SetupResult> {
  const { fm, doc } = build;
  const env = readEnvFile(doc.root, fm.envFile);
  if (env.error) return { ok: false, results: [], error: env.error };
  const cwd = resolveCwd({ root: doc.root, fm }, undefined);
  if (!cwd.ok) return { ok: false, results: [], error: `Working directory not found: ${fm.cwd}` };
  const masker = new Masker(secretValues(fm, env.vars), fm.mask);
  const results: SetupResult['results'] = [];
  for (const [i, command] of fm.setup.entries()) {
    if (isStopped()) return { ok: false, results, error: 'Stopped' };
    listener.onCommand?.(command, i);
    const run = startRun(
      { command, cwd: cwd.abs, shell: fm.shell, env: buildEnv({ fm, root: doc.root, envFileVars: env.vars }), timeoutSec: fm.timeout, masker },
      { onOutput: (stream, data, seq) => listener.onOutput?.(command, stream, data, seq) },
    );
    const result = await run.done;
    results.push({ command, result });
    if (result.error || result.timedOut || result.exitCode !== 0) {
      return { ok: false, results, error: result.error ?? (result.timedOut ? `Timed out: ${command}` : `Exit code ${result.exitCode}: ${command}`) };
    }
  }
  return { ok: true, results };
}
