// P0 tests: authentication, Host and Origin checks, port selection (SEC-1, SEC-2, SEC-3, CLI-2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:net';
import { join } from 'node:path';
import { startPresent, type RunningServer } from '../../src/server/present';
import { fakeClientDir, login, openWs, rawGet } from '../helpers/http';

const demo = join(import.meta.dirname, '..', '..', 'examples', 'demo.mdx');
let server: RunningServer;
let port: number;
let cookie: string;

beforeAll(async () => {
  server = await startPresent({ file: demo, port: 47400, locked: false, editor: 'vscode', dev: false, clientDir: fakeClientDir() });
  port = server.port;
  cookie = await login(server.url);
});

afterAll(async () => {
  await server.close();
});

describe('HTTP authentication', () => {
  it('listens on the loopback address and prints a URL with a token', () => {
    expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/\?t=[0-9a-f]{32}$/);
  });

  it('refuses a request without the cookie', async () => {
    expect((await rawGet(port, '/api/health')).status).toBe(401);
    expect((await rawGet(port, '/')).status).toBe(401);
    expect((await rawGet(port, '/api/document')).status).toBe(401);
  });

  it('serves the agent guide without the cookie, but not to a wrong Host (AGT-5, SEC-2, SEC-3)', async () => {
    for (const path of ['/llms.txt', '/llms-full.txt']) {
      const res = await rawGet(port, path);
      expect(res.status, path).toBe(200);
      expect(res.headers['content-type']).toContain('text/markdown');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(res.body.startsWith('# Codestage\n')).toBe(true);
    }
    expect((await rawGet(port, '/llms.txt', { host: `evil.example:${port}` })).status).toBe(403);
    // Only the guide is open: a similar path still needs the cookie.
    expect((await rawGet(port, '/llms.txt.map')).status).toBe(401);
    expect((await rawGet(port, '/LLMS.TXT')).status).toBe(401);
  });

  it('refuses a wrong token', async () => {
    const res = await rawGet(port, '/?t=00000000000000000000000000000000');
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('exchanges the token for an HttpOnly SameSite=Strict cookie and redirects to /', async () => {
    const u = new URL(server.url);
    const res = await rawGet(port, `/${u.search}`);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/');
    const set = String(res.headers['set-cookie']);
    expect(set).toContain('HttpOnly');
    expect(set).toContain('SameSite=Strict');
    expect(set).not.toContain(u.searchParams.get('t')!);
  });

  it('accepts a request with the cookie', async () => {
    const res = await rawGet(port, '/api/health', { cookie });
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ name: 'codestage' });
    expect((await rawGet(port, '/', { cookie })).status).toBe(200);
  });

  it('refuses a wrong Host header, also with the cookie (DNS rebinding)', async () => {
    const res = await rawGet(port, '/api/health', { cookie, host: `evil.example:${port}` });
    expect(res.status).toBe(403);
    expect((await rawGet(port, '/api/health', { cookie, host: `localhost:${port}` })).status).toBe(200);
  });

  it('refuses a wrong cookie value', async () => {
    const name = cookie.split('=')[0];
    expect((await rawGet(port, '/api/health', { cookie: `${name}=ffffffffffffffffffffffffffffffff` })).status).toBe(401);
  });

  it('sends a content security policy that allows only this server', async () => {
    const res = await rawGet(port, '/', { cookie });
    expect(String(res.headers['content-security-policy'])).toContain("default-src 'self'");
  });
});

describe('WebSocket authentication', () => {
  const origin = () => `http://127.0.0.1:${port}`;

  it('sends hello to an authenticated client with the right origin', async () => {
    const r = await openWs(port, { cookie, origin: origin() });
    expect(r.error).toBeNull();
    expect(r.firstMessage).toMatchObject({ type: 'hello', protocol: 1 });
    r.ws?.close();
  });

  it('refuses a WebSocket without the cookie', async () => {
    const r = await openWs(port, { origin: origin() });
    expect(r.error).toBe('status 401');
  });

  it('refuses a WebSocket from another origin', async () => {
    const r = await openWs(port, { cookie, origin: 'http://evil.example' });
    expect(r.error).toBe('status 403');
  });

  it('refuses a WebSocket with a wrong Host header', async () => {
    const r = await openWs(port, { cookie, origin: origin(), host: `evil.example:${port}` });
    expect(r.error).toBe('status 403');
  });
});

describe('port selection', () => {
  it('uses the next free port when the port is in use', async () => {
    const blocker: Server = createServer();
    const busy = await new Promise<number>((resolve) => blocker.listen(47450, '127.0.0.1', () => resolve(47450)));
    try {
      const s2 = await startPresent({ file: demo, port: busy, locked: false, editor: 'vscode', dev: false, clientDir: fakeClientDir() });
      expect(s2.port).toBeGreaterThan(busy);
      await s2.close();
    } finally {
      blocker.close();
    }
  });
});
