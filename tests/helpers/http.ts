// Helpers for integration tests: raw HTTP requests with any Host header, and a WebSocket client.
import { request } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

export interface RawResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

export function rawGet(port: number, path: string, headers: Record<string, string> = {}): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, path, method: 'GET', headers: { host: `127.0.0.1:${port}`, ...headers } },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c: string) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

/** Exchanges the token in the URL for the session cookie. Returns the Cookie header value. */
export async function login(url: string): Promise<string> {
  const u = new URL(url);
  const res = await rawGet(Number(u.port), `/${u.search}`);
  if (res.status !== 302) throw new Error(`login failed: ${res.status}`);
  const set = res.headers['set-cookie'];
  const first = Array.isArray(set) ? set[0] : set;
  if (!first) throw new Error('no cookie');
  return first.split(';')[0]!;
}

export interface WsResult {
  ws: WebSocket | null;
  error: string | null;
  firstMessage: unknown;
}

export function openWs(port: number, headers: Record<string, string>): Promise<WsResult> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    const timer = setTimeout(() => resolve({ ws: null, error: 'timeout', firstMessage: null }), 5000);
    ws.once('message', (data) => {
      clearTimeout(timer);
      resolve({ ws, error: null, firstMessage: JSON.parse(String(data)) });
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      resolve({ ws: null, error: err.message, firstMessage: null });
    });
    ws.once('unexpected-response', (_req, res) => {
      clearTimeout(timer);
      resolve({ ws: null, error: `status ${res.statusCode}`, firstMessage: null });
    });
  });
}

export function fakeClientDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cs-client-'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>test</title><div id="root"></div>');
  return dir;
}
