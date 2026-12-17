// Terminal sessions over the WebSocket (A-11, EL-TERM-1 … 3, EL-TERM-5, SEC-5, NFR-10).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type WebSocket from 'ws';
import { startPresent, type RunningServer } from '../../src/server/present';
import { loadPty } from '../../src/server/terminal/pty';
import type { ServerMessage } from '../../src/shared/protocol';
import { fakeClientDir, login, openWs } from '../helpers/http';

const sampleApp = join(import.meta.dirname, '..', '..', 'examples', 'sample-app');

function demo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-term-'));
  writeFileSync(join(dir, 'demo.mdx'), `---\nroot: ${sampleApp}\n---\n\n# Shell\n\n\`\`\`terminal id=t shell=bash\npython3 -m importer ask\n\`\`\`\n`);
  return join(dir, 'demo.mdx');
}

let server: RunningServer | null = null;
afterEach(async () => {
  await server?.close();
  server = null;
  delete process.env.CODESTAGE_NO_PTY;
});

async function connect(locked = false) {
  server = await startPresent({ file: demo(), port: 47740, locked, editor: 'vscode', dev: false, clientDir: fakeClientDir(), watch: false });
  const cookie = await login(server.url);
  const r = await openWs(server.port, { cookie, origin: `http://127.0.0.1:${server.port}` });
  const ws = r.ws as WebSocket;
  const hello = r.firstMessage as Extract<ServerMessage, { type: 'hello' }>;
  let text = '';
  const messages: ServerMessage[] = [];
  ws.on('message', (d) => {
    const m = JSON.parse(String(d)) as ServerMessage;
    messages.push(m);
    if (m.type === 'term.data') text += m.data;
  });
  const until = async (p: () => boolean, ms = 10_000) => {
    const t0 = Date.now();
    while (!p()) {
      if (Date.now() - t0 > ms) throw new Error(`timeout; terminal text:\n${text}`);
      await new Promise((r) => setTimeout(r, 30));
    }
  };
  return { ws, hello, messages, text: () => text, until };
}

const ptyAvailable = (await loadPty()).available;

describe.skipIf(!ptyAvailable)('terminal sessions (node-pty loads on this machine)', () => {
  it('prefills the prompt, runs an interactive program, and ends on close (EL-TERM-1, EL-TERM-2)', async () => {
    const c = await connect();
    expect(c.hello.capabilities.terminal).toBe(true);
    c.ws.send(JSON.stringify({ type: 'term.open', termId: 'a', blockId: 't', cols: 80, rows: 24 }));
    await c.until(() => c.messages.some((m) => m.type === 'term.ready'));
    // The prefill is typed but not run.
    await c.until(() => c.text().includes('python3 -m importer ask'));
    expect(c.text()).not.toContain('Your name:');
    c.ws.send(JSON.stringify({ type: 'term.input', termId: 'a', data: '\r' }));
    await c.until(() => c.text().includes('Your name:'));
    c.ws.send(JSON.stringify({ type: 'term.input', termId: 'a', data: 'Ada\r' }));
    await c.until(() => c.text().includes('Hello, Ada!'));
    c.ws.send(JSON.stringify({ type: 'term.resize', termId: 'a', cols: 40, rows: 10 }));
    c.ws.send(JSON.stringify({ type: 'term.input', termId: 'a', data: 'stty size\r' }));
    await c.until(() => c.text().includes('10 40'));
    c.ws.send(JSON.stringify({ type: 'term.input', termId: 'a', data: 'exit 7\r' }));
    await c.until(() => c.messages.some((m) => m.type === 'term.exit'));
    expect(c.messages.find((m) => m.type === 'term.exit')).toMatchObject({ termId: 'a', exitCode: 7 });
  });

  it('with --locked, refuses term.open (SEC-5)', async () => {
    const c = await connect(true);
    expect(c.hello.capabilities.terminal).toBe(false);
    expect(c.hello.capabilities.terminalReason).toContain('--locked');
    c.ws.send(JSON.stringify({ type: 'term.open', termId: 'b', blockId: 't', cols: 80, rows: 24 }));
    await c.until(() => c.messages.some((m) => m.type === 'error'));
    expect(c.messages.find((m) => m.type === 'error')).toMatchObject({ code: 'refused' });
  });
});

describe('without node-pty (NFR-10, EL-TERM-5)', () => {
  it('the server starts, the capability is off, and term.open gives an error', async () => {
    process.env.CODESTAGE_NO_PTY = '1';
    const c = await connect();
    expect(c.hello.capabilities.terminal).toBe(false);
    expect(c.hello.capabilities.terminalReason).toContain('Terminal is not available on this machine');
    c.ws.send(JSON.stringify({ type: 'term.open', termId: 'c', blockId: 't', cols: 80, rows: 24 }));
    await c.until(() => c.messages.some((m) => m.type === 'error'));
    expect(c.messages.find((m) => m.type === 'error')).toMatchObject({ code: 'no-terminal' });
  });
});
