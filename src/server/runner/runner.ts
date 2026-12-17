// Command runner (A-10): spawn, two streams, masking, stop, time limit, size limit, shutdown.
// The WebSocket handler, rehearse, and the setup commands all use it.
import { spawn, type ChildProcess } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import type { Stream } from '../../shared/protocol';
import type { Masker } from './masker';

export const MAX_OUTPUT_BYTES = 5 * 1024 * 1024;
export const KILL_AFTER_MS = 3000;

export interface RunOptions {
  command: string;
  cwd: string;
  shell: string;
  env: NodeJS.ProcessEnv;
  timeoutSec: number;
  masker: Masker;
  maxBytes?: number;
}

export interface RunResult {
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  timedOut: boolean;
  stopped: boolean;
  truncated: boolean;
  /** The process did not start; the message says why. */
  error?: string;
}

export interface RunListener {
  onStart?(startedAt: number): void;
  onOutput?(stream: Stream, data: string, seq: number, t: number): void;
}

/** Live process groups, stopped on shutdown (RUN-12). */
const liveGroups = new Set<number>();

function killGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    // The group is gone.
  }
}

/** SIGTERM to all live process groups; SIGKILL to those still alive after 3 seconds (RUN-12). */
export function stopAllRuns(signal: NodeJS.Signals = 'SIGTERM'): void {
  const pids = [...liveGroups];
  for (const pid of pids) killGroup(pid, signal);
  if (signal !== 'SIGKILL' && pids.length) {
    setTimeout(() => pids.forEach((pid) => killGroup(pid, 'SIGKILL')), KILL_AFTER_MS).unref();
  }
}

let shutdownInstalled = false;
function installShutdown(): void {
  if (shutdownInstalled) return;
  shutdownInstalled = true;
  process.on('exit', () => stopAllRuns('SIGKILL'));
}

export class Run {
  private child: ChildProcess | null = null;
  private killTimer: NodeJS.Timeout | null = null;
  private timeoutTimer: NodeJS.Timeout | null = null;
  private timedOut = false;
  private stopped = false;
  private bytes = 0;
  private truncated = false;
  private seq = 0;
  readonly done: Promise<RunResult>;
  private startedAt = 0;

  constructor(
    private readonly opts: RunOptions,
    private readonly listener: RunListener = {},
  ) {
    installShutdown();
    this.done = this.start();
  }

  private start(): Promise<RunResult> {
    return new Promise<RunResult>((resolveDone) => {
      this.startedAt = Date.now();
      let child: ChildProcess;
      try {
        child = spawn(this.opts.shell, ['-c', this.opts.command], {
          cwd: this.opts.cwd,
          env: this.opts.env,
          detached: true, // own process group, so that stop reaches child processes (RUN-7)
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (e) {
        resolveDone(this.result(null, null, (e as Error).message));
        return;
      }
      this.child = child;
      let settled = false;
      const finish = (r: RunResult) => {
        if (settled) return;
        settled = true;
        // The SIGKILL timer stays: a child process that ignores SIGTERM can outlive the shell.
        if (this.timeoutTimer) clearTimeout(this.timeoutTimer);
        if (child.pid) liveGroups.delete(child.pid);
        resolveDone(r);
      };
      const max = this.opts.maxBytes ?? MAX_OUTPUT_BYTES;
      const emit = (stream: Stream) => (text: string) => {
        if (!text) return;
        if (this.truncated) return;
        const size = Buffer.byteLength(text);
        if (this.bytes + size > max) {
          // Keep at most 5 MB; the process continues (RUN-9).
          const room = max - this.bytes;
          const head = room > 0 ? Buffer.from(text).subarray(0, room).toString('utf8') : '';
          this.truncated = true;
          this.bytes = max;
          if (head) this.listener.onOutput?.(stream, head, this.seq++, Date.now() - this.startedAt);
          return;
        }
        this.bytes += size;
        this.listener.onOutput?.(stream, text, this.seq++, Date.now() - this.startedAt);
      };
      const out = this.opts.masker.stream(emit('stdout'));
      const errStream = this.opts.masker.stream(emit('stderr'));
      child.once('error', (err) => {
        out.flush();
        errStream.flush();
        finish(this.result(null, null, err.message));
      });
      if (!child.pid) return; // 'error' follows
      liveGroups.add(child.pid);
      this.listener.onStart?.(this.startedAt);

      const decOut = new StringDecoder('utf8');
      const decErr = new StringDecoder('utf8');
      child.stdout!.on('data', (b: Buffer) => out.write(decOut.write(b)));
      child.stderr!.on('data', (b: Buffer) => errStream.write(decErr.write(b)));

      if (this.opts.timeoutSec > 0) {
        this.timeoutTimer = setTimeout(() => {
          this.timedOut = true;
          this.terminate();
        }, this.opts.timeoutSec * 1000);
      }

      let exitInfo: { code: number | null; signal: NodeJS.Signals | null } | null = null;
      const complete = () => {
        out.write(decOut.end());
        errStream.write(decErr.end());
        out.flush();
        errStream.flush();
        // Background processes that the command left behind end with it (RUN-12).
        if (child.pid) {
          const pid = child.pid;
          killGroup(pid, 'SIGTERM');
          setTimeout(() => killGroup(pid, 'SIGKILL'), KILL_AFTER_MS).unref();
        }
        finish(this.result(exitInfo?.code ?? null, exitInfo?.signal ?? null));
      };
      child.once('exit', (code, signal) => {
        exitInfo = { code, signal };
        // A child process can keep the pipes open; do not wait for it longer than a moment.
        const t = setTimeout(complete, 300);
        child.once('close', () => {
          clearTimeout(t);
          complete();
        });
      });
    });
  }

  private result(code: number | null, signal: string | null, error?: string): RunResult {
    const r: RunResult = {
      exitCode: code,
      signal,
      durationMs: Date.now() - this.startedAt,
      timedOut: this.timedOut,
      stopped: this.stopped,
      truncated: this.truncated,
    };
    if (error) r.error = error;
    return r;
  }

  /** SIGTERM to the process group; SIGKILL after 3 seconds (RUN-7, RUN-8). */
  private terminate(): void {
    const pid = this.child?.pid;
    if (!pid) return;
    killGroup(pid, 'SIGTERM');
    if (!this.killTimer) {
      this.killTimer = setTimeout(() => killGroup(pid, 'SIGKILL'), KILL_AFTER_MS);
      this.killTimer.unref();
    }
  }

  stop(): void {
    this.stopped = true;
    this.terminate();
  }
}

export function startRun(opts: RunOptions, listener?: RunListener): Run {
  return new Run(opts, listener);
}
