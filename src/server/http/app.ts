// Fastify app: static files, HTTP API, WebSocket upgrade, all on one port (D-1, A-8).
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import type { DemoDocument, Recording } from '../../shared/model';
import {
  type AuthConfig,
  checkUpgrade,
  cookieName,
  hasValidCookie,
  hostAllowed,
  safeEqual,
} from './auth';

export interface AppHost {
  document(): DemoDocument;
  recording(key: string): Promise<Recording | null>;
  connect(ws: WebSocket): void;
  health(): Record<string, unknown>;
  /** The agent guide (AGT-5). */
  llms(): string;
}

export interface AppOptions {
  auth: AuthConfig;
  host: AppHost;
  clientDir: string;
  /** Development mode: Vite runs as middleware in this process (A-18, R-3). */
  dev?: boolean;
  logger?: boolean;
}

export const LOOPBACK = '127.0.0.1';
const GUIDE_PATHS = new Set(['/llms.txt', '/llms-full.txt']);
const RECORDING_KEY = /^[A-Za-z0-9_-]{1,80}-[0-9a-f]{12}$/;

const UNAUTHORIZED_PAGE = `<!doctype html><meta charset="utf-8"><title>Codestage</title>
<body style="font-family:system-ui;margin:3rem;max-width:40rem">
<h1>Not signed in</h1>
<p>Open the address that <code>codestage</code> printed in the terminal. It contains a one-time token.</p>
</body>`;

export async function createApp(opts: AppOptions): Promise<FastifyInstance> {
  const { auth, host } = opts;
  const app = Fastify({ logger: opts.logger ?? false, forceCloseConnections: true });
  const cookie = cookieName(auth.port);

  // Host check and authentication run before every route and middleware (SEC-2, SEC-3).
  app.addHook('onRequest', async (req, reply) => {
    if (!hostAllowed(req.headers.host, auth.port)) {
      return reply.code(403).type('text/plain').send('Host not allowed');
    }
    const url = new URL(req.url, 'http://localhost');
    // The agent guide is static documentation with no project data: no cookie needed (AGT-5, SEC-2).
    if (req.method === 'GET' && GUIDE_PATHS.has(url.pathname)) return;
    if (req.method === 'GET' && url.pathname === '/' && url.searchParams.has('t')) {
      const t = url.searchParams.get('t') ?? '';
      if (!safeEqual(t, auth.token)) return reply.code(401).type('text/html').send(UNAUTHORIZED_PAGE);
      reply.header(
        'set-cookie',
        `${cookie}=${encodeURIComponent(auth.session)}; HttpOnly; SameSite=Strict; Path=/`,
      );
      return reply.redirect('/', 302);
    }
    if (!hasValidCookie(req.headers.cookie, auth)) {
      const wantsHtml = (req.headers.accept ?? '').includes('text/html');
      return wantsHtml
        ? reply.code(401).type('text/html').send(UNAUTHORIZED_PAGE)
        : reply.code(401).send({ error: 'unauthorized' });
    }
  });

  app.addHook('onSend', async (req, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('cache-control', 'no-store');
    if (!opts.dev) {
      // No resource from another machine (NFR-8).
      reply.header(
        'content-security-policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          `connect-src 'self' ws://127.0.0.1:${auth.port} ws://localhost:${auth.port}`,
          "worker-src 'self' blob:",
          "frame-ancestors 'none'",
        ].join('; '),
      );
    }
  });

  app.get('/api/health', async () => host.health());
  for (const path of GUIDE_PATHS) {
    app.get(path, async (_req, reply) => reply.type('text/markdown; charset=utf-8').send(host.llms()));
  }
  app.get('/api/document', async () => host.document());
  app.get<{ Params: { key: string } }>('/api/recordings/:key', async (req, reply) => {
    if (!RECORDING_KEY.test(req.params.key)) return reply.code(400).send({ error: 'invalid key' });
    const rec = await host.recording(req.params.key);
    if (!rec) return reply.code(404).send({ error: 'not found' });
    return rec;
  });

  if (opts.dev) {
    const { default: middie } = await import('@fastify/middie');
    const { createServer: createVite } = await import('vite');
    await app.register(middie);
    const vite = await createVite({
      configFile: new URL('../../../vite.config.ts', import.meta.url).pathname,
      server: { middlewareMode: true, hmr: { server: app.server } },
      appType: 'spa',
    });
    // API routes go past Vite; its page fallback would answer them with index.html.
    app.use((req: { url?: string }, res: unknown, next: () => void) => {
      const path = (req.url ?? '').split('?')[0] ?? '';
      if (path.startsWith('/api/') || GUIDE_PATHS.has(path)) return next();
      (vite.middlewares as unknown as (a: unknown, b: unknown, c: () => void) => void)(req, res, next);
    });
    app.addHook('onClose', async () => vite.close());
  } else {
    if (!existsSync(opts.clientDir)) {
      throw new Error(`The browser application is not built: ${opts.clientDir} is missing. Run "npm run build".`);
    }
    await app.register(fastifyStatic, { root: opts.clientDir, prefix: '/', index: ['index.html'], wildcard: true });
  }

  // One WebSocket endpoint on the same port (A-9). The upgrade checks Host, Origin, and cookie.
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
  app.server.on('upgrade', (req, socket, head) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/ws') {
      // In development the Vite hot reload socket uses the same server (R-3).
      if (!opts.dev) socket.destroy();
      return;
    }
    const check = checkUpgrade(req, auth);
    if (!check.ok) {
      socket.write(`HTTP/1.1 ${check.status} ${check.reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => host.connect(ws));
  });
  // preClose, not onClose: the HTTP server waits for open WebSockets before onClose runs.
  app.addHook('preClose', async () => {
    for (const c of wss.clients) c.terminate();
    wss.close();
  });

  return app;
}

function portFree(port: number, hostName: string): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, hostName);
  });
}

/** The first free port from `start` on (CLI-2). */
export async function findFreePort(start: number, tries = 50): Promise<number> {
  for (let p = start; p < start + tries && p <= 65535; p++) {
    if (await portFree(p, LOOPBACK)) return p;
  }
  throw new Error(`No free port between ${start} and ${start + tries - 1}`);
}
