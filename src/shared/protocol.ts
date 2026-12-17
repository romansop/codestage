// WebSocket protocol (docs/ARCHITECTURE.md A-9). Server and browser compile against this file.
import type { Capabilities } from './model';

export const PROTOCOL_VERSION = 1;

export type Stream = 'stdout' | 'stderr';

// Browser to server
export type ClientMessage =
  | { type: 'run.start'; runId: string; blockId: string; command?: string }
  | { type: 'run.stop'; runId: string }
  | { type: 'term.open'; termId: string; blockId: string; cols: number; rows: number }
  | { type: 'term.input'; termId: string; data: string }
  | { type: 'term.resize'; termId: string; cols: number; rows: number }
  | { type: 'term.close'; termId: string }
  | { type: 'setup.start'; runId: string };

export interface RunExit {
  runId: string;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  timedOut: boolean;
  truncated: boolean;
  recorded: boolean;
}

// Server to browser
export type ServerMessage =
  | { type: 'hello'; protocol: number; capabilities: Capabilities; revision: number }
  | { type: 'doc.changed'; revision: number }
  | { type: 'run.started'; runId: string; startedAt: number }
  | { type: 'run.output'; runId: string; stream: Stream; seq: number; data: string }
  | ({ type: 'run.exit' } & RunExit)
  | { type: 'run.error'; runId: string; message: string }
  | { type: 'term.ready'; termId: string }
  | { type: 'term.data'; termId: string; data: string }
  | { type: 'term.exit'; termId: string; exitCode: number }
  | { type: 'setup.output'; runId: string; stream: Stream; seq: number; data: string; command: string }
  | ({ type: 'setup.exit'; ok: boolean; error?: string } & RunExit)
  | { type: 'error'; code: string; message: string };

export function isClientMessage(value: unknown): value is ClientMessage {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const str = (k: string) => typeof v[k] === 'string';
  const num = (k: string) => typeof v[k] === 'number' && Number.isFinite(v[k]);
  switch (v.type) {
    case 'run.start':
      return str('runId') && str('blockId') && (v.command === undefined || str('command'));
    case 'run.stop':
      return str('runId');
    case 'term.open':
      return str('termId') && str('blockId') && num('cols') && num('rows');
    case 'term.input':
      return str('termId') && str('data');
    case 'term.resize':
      return str('termId') && num('cols') && num('rows');
    case 'term.close':
      return str('termId');
    case 'setup.start':
      return str('runId');
    default:
      return false;
  }
}
