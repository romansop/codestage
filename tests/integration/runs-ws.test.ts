// Run messages over the WebSocket (A-9, SEC-4, SEC-5, SEC-7, RUN-11, NFR-7, RUN-12).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type WebSocket from 'ws';
import { startPresent, type RunningServer } from '../../src/server/present';
import type { ServerMessage } from '../../src/shared/protocol';
import { fakeClientDir, login, openWs } from '../helpers/http';

const sampleApp = join(import.meta.dirname, '..', '..', 'examples', 'sample-app');
const TOKEN = 'tok_9f8e7d6c5b4a';

function demo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-runs-'));
  writeFileSync(join(dir, 'secrets.env'), `API_TOKEN=${TOKEN}\nPLAIN=visible-value\n`);
  writeFileSync(
    join(dir, 'demo.mdx'),
    `---
root: ${sampleApp}
envFile: ${join(dir, 'secrets.env')}
---

# Runs

\`\`\`run id=env
python3 -m importer env API_TOKEN PLAIN
\`\`\`

\`\`\`run id=edit editable
echo original
\`\`\`

\`\`\`run id=slow
python3 -m importer slow --lines 50 --delay 0.2
\`\`\`

\`\`\`run id=kids
python3 -m importer children
\`\`\`
`,
  );
  return join(dir, 'demo.mdx');
}

let server: RunningServer | null = null;
afterEach(async () => {
  await server?.close();
  server = null;
});

async function connect(locked = false): Promise<{ ws: WebSocket; messages: ServerMessage[]; next: (p: (m: ServerMessage) => boolean) => Promise<ServerMessage> }> {
  server = await startPresent({ file: demo(), port: 47700, locked, editor: 'vscode', dev: false, clientDir: fakeClientDir(), watch: false });
  const cookie = await login(server.url);
  const r = await openWs(server.port, { cookie, origin: `http://127.0.0.1:${server.port}` });
  const ws = r.ws!;
  const messages: ServerMessage[] = [];
  const waiters: { p: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[] = [];
  ws.on('message', (d) => {
    const m = JSON.parse(String(d)) as ServerMessage;
    messages.push(m);
    for (const w of [...waiters]) {
      if (w.p(m)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(m);
      }
    }
  });
  const next = (p: (m: ServerMessage) => boolean) =>
    new Promise<ServerMessage>((resolve, reject) => {
      const found = messages.find(p);
      if (found) return resolve(found);
      waiters.push({ p, resolve });
      setTimeout(() => reject(new Error('timeout waiting for a message')), 15_000);
    });
  return { ws, messages, next };
}

describe('run messages', () => {
  it('a token from envFile never reaches the browser in clear text (SEC-7)', async () => {
    const c = await connect();
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'a', blockId: 'env' }));
    await c.next((m) => m.type === 'run.exit');
    const all = JSON.stringify(c.messages);
    expect(all).not.toContain(TOKEN);
    expect(all).toContain('API_TOKEN=••••••');
    expect(all).toContain('PLAIN=visible-value');
    // A passed live run of the unchanged command becomes the recording (REH-2), masked (REH-4).
    expect(c.messages.find((m) => m.type === 'run.exit')).toMatchObject({ recorded: true });
  });

  it('runs a changed command only for an editable block (SEC-4)', async () => {
    const c = await connect();
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'b', blockId: 'edit', command: 'echo changed' }));
    expect(await c.next((m) => m.type === 'run.exit' && m.runId === 'b')).toMatchObject({ recorded: false });
    expect(JSON.stringify(c.messages)).toContain('changed\\n');
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'c', blockId: 'env', command: 'echo injected' }));
    const refused = await c.next((m) => m.type === 'error');
    expect(refused).toMatchObject({ code: 'refused' });
    expect(JSON.stringify(c.messages)).not.toContain('injected\\n');
  });

  it('with --locked, refuses a changed command also for an editable block (SEC-5)', async () => {
    const c = await connect(true);
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'd', blockId: 'edit', command: 'echo changed' }));
    expect(await c.next((m) => m.type === 'error')).toMatchObject({ code: 'refused' });
  });

  it('allows one active run per block, runs of different blocks at the same time (RUN-11), and fast output (NFR-7)', async () => {
    const c = await connect();
    const t0 = Date.now();
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'e1', blockId: 'slow' }));
    await c.next((m) => m.type === 'run.output' && m.runId === 'e1');
    // python3 starts in less than a second; the first line follows at once.
    expect(Date.now() - t0).toBeLessThan(1500);
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'e2', blockId: 'slow' }));
    expect(await c.next((m) => m.type === 'run.error' && m.runId === 'e2')).toMatchObject({ message: expect.stringContaining('Stop it first') });
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'f', blockId: 'env' }));
    await c.next((m) => m.type === 'run.exit' && m.runId === 'f');
    c.ws.send(JSON.stringify({ type: 'run.stop', runId: 'e1' }));
    expect(await c.next((m) => m.type === 'run.exit' && m.runId === 'e1')).toMatchObject({ exitCode: null });
  });

  it('an unknown block gives run.error', async () => {
    const c = await connect();
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'g', blockId: 'nope' }));
    expect(await c.next((m) => m.type === 'run.error')).toMatchObject({ runId: 'g' });
  });

  it('closing the server stops its runs and their child processes (RUN-12)', async () => {
    const c = await connect();
    c.ws.send(JSON.stringify({ type: 'run.start', runId: 'h', blockId: 'kids' }));
    const out = await c.next((m) => m.type === 'run.output' && /child \d+/.test(m.data));
    const [, parent, child] = /parent (\d+) child (\d+)/.exec(out.type === 'run.output' ? out.data : '')!.map(Number) as [number, number, number];
    await server!.close();
    server = null;
    await new Promise((r) => setTimeout(r, 300));
    expect(() => process.kill(parent, 0)).toThrow();
    expect(() => process.kill(child, 0)).toThrow();
  });
});
