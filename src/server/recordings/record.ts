// Builds a recording from a finished run (REH-1, REH-2, REH-4). The chunks are masked already.
import { execFileSync } from 'node:child_process';
import type { Recording, RecordingChunk } from '../../shared/model';
import type { RunSpec } from '../resolvers/context';
import type { RunResult } from '../runner/runner';

export function gitCommit(root: string): string | null {
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

/** A run is worth a recording when it ended by itself with the expected exit code. */
export function passed(spec: RunSpec, r: RunResult): boolean {
  return !r.error && !r.timedOut && !r.stopped && r.exitCode === spec.expect;
}

export function makeRecording(
  spec: RunSpec,
  r: RunResult,
  chunks: RecordingChunk[],
  source: Recording['source'],
  root: string,
): Recording {
  return {
    version: 1,
    key: spec.recordingKey,
    blockId: spec.blockId,
    command: spec.command,
    cwd: spec.cwd,
    exitCode: r.exitCode ?? -1,
    durationMs: r.durationMs,
    recordedAt: new Date().toISOString(),
    gitCommit: gitCommit(root),
    source,
    chunks,
  };
}
