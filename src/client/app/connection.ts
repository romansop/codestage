import type { ClientMessage, ServerMessage } from '../../shared/protocol';
import type { Connection } from './ws';

let current: Connection | null = null;

export function setConnection(c: Connection): void {
  current = c;
}

export function send(msg: ClientMessage): void {
  current?.send(msg);
}

export function onServerMessage(fn: (m: ServerMessage) => void): () => void {
  return current?.onMessage(fn) ?? (() => {});
}
