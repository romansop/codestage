// Present mode: one server, one port, one document (CLI-1, D-1).
import { resolve } from 'node:path';
import type { WebSocket } from 'ws';
import type { DemoDocument, Recording } from '../shared/model';
import { PROTOCOL_VERSION, type ServerMessage } from '../shared/protocol';
import { type AppHost, LOOPBACK, createApp, findFreePort } from './http/app';
import { newSecret } from './http/auth';
import { clientDir, versionInfo } from './paths';

export interface PresentOptions {
  file: string;
  port: number;
  locked: boolean;
  editor: string;
  dev: boolean;
  logger?: boolean;
  /** Folder of the built browser application. Tests set it. */
  clientDir?: string;
}

export interface RunningServer {
  url: string;
  port: number;
  close(): Promise<void>;
}

function emptyDocument(file: string, locked: boolean): DemoDocument {
  return {
    version: 1,
    revision: 1,
    file,
    root: resolve(file, '..'),
    meta: { title: 'Codestage', theme: 'auto' },
    capabilities: { terminal: false, editable: !locked, setup: false },
    slides: [],
    blocks: {},
    diagnostics: [],
    stale: false,
  };
}

export async function startPresent(opts: PresentOptions): Promise<RunningServer> {
  const file = resolve(opts.file);
  const doc = emptyDocument(file, opts.locked);
  const sockets = new Set<WebSocket>();
  const started = Date.now();

  const send = (ws: WebSocket, msg: ServerMessage) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  };

  const host: AppHost = {
    document: () => doc,
    recording: async (): Promise<Recording | null> => null,
    connect(ws) {
      sockets.add(ws);
      send(ws, { type: 'hello', protocol: PROTOCOL_VERSION, capabilities: doc.capabilities, revision: doc.revision });
      ws.on('close', () => sockets.delete(ws));
    },
    health: () => ({
      name: 'codestage',
      ...versionInfo(),
      revision: doc.revision,
      uptimeMs: Date.now() - started,
      connections: sockets.size,
    }),
  };

  const port = await findFreePort(opts.port);
  const token = newSecret();
  const app = await createApp({
    auth: { port, token, session: newSecret() },
    host,
    clientDir: opts.clientDir ?? clientDir(),
    dev: opts.dev,
    logger: opts.logger,
  });
  await app.listen({ port, host: LOOPBACK });
  return {
    url: `http://${LOOPBACK}:${port}/?t=${token}`,
    port,
    close: () => app.close(),
  };
}
