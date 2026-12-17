// Present mode: one server, one port, one document (CLI-1, D-1).
import { agentGuide } from './llms';
import { resolve } from 'node:path';
import type { WebSocket } from 'ws';
import type { DemoDocument, Recording, RecordingInfo } from '../shared/model';
import { PROTOCOL_VERSION, isClientMessage, type ClientMessage, type ServerMessage } from '../shared/protocol';
import { type AppHost, LOOPBACK, createApp, findFreePort } from './http/app';
import { newSecret } from './http/auth';
import { clientDir, versionInfo } from './paths';
import { type BuildResult, buildDocument, sortDiagnostics } from './pipeline';
import { DocWatcher } from './watch/watcher';
import { attachRuns } from './ws/runs';
import { attachRecordings } from './ws/recordings';
import { attachTerminals } from './ws/terminals';
import { loadPty } from './terminal/pty';
import { stopAllRuns } from './runner/runner';

export interface PresentOptions {
  file: string;
  port: number;
  locked: boolean;
  editor: string;
  dev: boolean;
  logger?: boolean;
  /** Folder of the built browser application. Tests set it. */
  clientDir?: string;
  /** Watch files and reload (A-16). Default true. */
  watch?: boolean;
}

export interface RunningServer {
  url: string;
  port: number;
  session: PresentSession;
  close(): Promise<void>;
}

/** One browser window: its WebSocket and the runs and terminals it started. */
export class ClientConnection {
  readonly cleanups: (() => void)[] = [];
  constructor(readonly ws: WebSocket) {}
  send(msg: ServerMessage): void {
    if (this.ws.readyState === this.ws.OPEN) this.ws.send(JSON.stringify(msg));
  }
}

export type MessageHandler = (conn: ClientConnection, msg: ClientMessage) => void | Promise<void>;

export class PresentSession {
  readonly file: string;
  current!: BuildResult;
  /** The last build that parsed; its slides stay visible during a fatal error (A-16). */
  private lastGood: BuildResult | null = null;
  private revision = 0;
  readonly connections = new Set<ClientConnection>();
  private readonly handlers = new Map<ClientMessage['type'], MessageHandler>();
  private watcher: DocWatcher | null = null;
  private building: Promise<void> | null = null;
  private again = false;
  readonly started = Date.now();

  constructor(readonly opts: PresentOptions) {
    this.file = resolve(opts.file);
  }

  /** Later phases register handlers for run, terminal, and setup messages. */
  on(type: ClientMessage['type'], handler: MessageHandler): void {
    this.handlers.set(type, handler);
  }

  terminalAvailable: { available: boolean; reason?: string } = { available: false, reason: 'Terminal is not available on this machine' };
  lookupRecording: (key: string) => RecordingInfo | null = () => null;
  loadRecording: (key: string) => Promise<Recording | null> = async () => null;

  async load(): Promise<void> {
    this.revision += 1;
    const result = await buildDocument(this.file, {
      editor: this.opts.editor,
      locked: this.opts.locked,
      terminal: this.terminalAvailable,
      revision: this.revision,
      lookupRecording: (k) => this.lookupRecording(k),
    });
    if (result.parsed) {
      this.lastGood = result;
      this.current = result;
    } else if (this.lastGood) {
      // Keep the last valid slides and show the new diagnostics (UI-13).
      const good = this.lastGood;
      const doc: DemoDocument = {
        ...good.doc,
        revision: this.revision,
        diagnostics: sortDiagnostics(result.doc.diagnostics),
        stale: true,
      };
      this.current = { ...good, doc, watch: new Set([...good.watch, ...result.watch]) };
    } else {
      this.current = result;
    }
    if (this.opts.watch !== false) {
      this.watcher ??= new DocWatcher(() => void this.reload());
      this.watcher.update(this.watchList());
    }
  }

  private watchList(): string[] {
    return [...this.current.watch];
  }

  /** Builds again and tells the browsers. Changes during a build give one more build. */
  async reload(): Promise<void> {
    if (this.building) {
      this.again = true;
      return this.building;
    }
    this.building = (async () => {
      do {
        this.again = false;
        await this.load();
        this.broadcast({ type: 'doc.changed', revision: this.current.doc.revision });
      } while (this.again);
    })().finally(() => {
      this.building = null;
    });
    return this.building;
  }

  broadcast(msg: ServerMessage): void {
    for (const c of this.connections) c.send(msg);
  }

  document(): DemoDocument {
    return this.current.doc;
  }

  connect(ws: WebSocket): void {
    const conn = new ClientConnection(ws);
    this.connections.add(conn);
    conn.send({ type: 'hello', protocol: PROTOCOL_VERSION, capabilities: this.current.doc.capabilities, revision: this.current.doc.revision });
    ws.on('message', (data) => {
      let msg: unknown;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return conn.send({ type: 'error', code: 'bad-message', message: 'The message is not JSON' });
      }
      if (!isClientMessage(msg)) return conn.send({ type: 'error', code: 'bad-message', message: 'Unknown or invalid message' });
      const handler = this.handlers.get(msg.type);
      if (!handler) return conn.send({ type: 'error', code: 'not-supported', message: `${msg.type} is not supported` });
      Promise.resolve(handler(conn, msg)).catch((e: unknown) =>
        conn.send({ type: 'error', code: 'internal', message: (e as Error).message }),
      );
    });
    ws.on('close', () => {
      this.connections.delete(conn);
      // Runs and terminal sessions of the connection end with it (A-9).
      for (const fn of conn.cleanups.splice(0)) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
    });
  }

  health(): Record<string, unknown> {
    return {
      name: 'codestage',
      ...versionInfo(),
      revision: this.current.doc.revision,
      uptimeMs: Date.now() - this.started,
      connections: this.connections.size,
    };
  }

  async close(): Promise<void> {
    await this.watcher?.close();
  }
}

export type SessionSetup = (session: PresentSession) => Promise<void> | void;
const setups: SessionSetup[] = [];

/** Features of later phases attach to each session here (runs, terminals, recordings). */
export function onSession(setup: SessionSetup): void {
  setups.push(setup);
}

export async function startPresent(opts: PresentOptions): Promise<RunningServer> {
  const session = new PresentSession(opts);
  attachRuns(session);
  attachRecordings(session);
  const pty = await loadPty();
  session.terminalAvailable = { available: pty.available, ...(pty.reason ? { reason: pty.reason } : {}) };
  attachTerminals(session, pty);
  for (const s of setups) await s(session);
  await session.load();

  const host: AppHost = {
    document: () => session.document(),
    recording: (key) => session.loadRecording(key),
    connect: (ws) => session.connect(ws),
    health: () => session.health(),
    llms: () => agentGuide(),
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
  app.addHook('preClose', async () => {
    // Stop all processes that this server started (RUN-12).
    stopAllRuns();
  });
  app.addHook('onClose', async () => session.close());
  await app.listen({ port, host: LOOPBACK });
  return {
    url: `http://${LOOPBACK}:${port}/?t=${token}`,
    port,
    session,
    close: () => app.close(),
  };
}
