// Session token, cookie, Host check, Origin check (SEC-2, SEC-3, A-17).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export interface AuthConfig {
  port: number;
  /** The token in the URL that the CLI prints. */
  token: string;
  /** The cookie value. Separate from the token, so the token never travels again after the exchange. */
  session: string;
}

export function newSecret(): string {
  return randomBytes(16).toString('hex');
}

export function cookieName(port: number): string {
  // Cookies do not separate ports; the port in the name keeps two servers apart.
  return `codestage_${port}`;
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export function allowedHosts(port: number): string[] {
  return [`127.0.0.1:${port}`, `localhost:${port}`];
}

export function hostAllowed(host: string | undefined, port: number): boolean {
  return host !== undefined && allowedHosts(port).includes(host.toLowerCase());
}

export function originAllowed(origin: string | undefined, port: number): boolean {
  return origin !== undefined && allowedHosts(port).some((h) => origin.toLowerCase() === `http://${h}`);
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function hasValidCookie(cookieHeader: string | undefined, auth: AuthConfig): boolean {
  const value = parseCookies(cookieHeader)[cookieName(auth.port)];
  return value !== undefined && safeEqual(value, auth.session);
}

export type UpgradeCheck = { ok: true } | { ok: false; status: number; reason: string };

/** Checks a WebSocket upgrade request: Host, Origin, and cookie. */
export function checkUpgrade(req: IncomingMessage, auth: AuthConfig): UpgradeCheck {
  if (!hostAllowed(req.headers.host, auth.port)) return { ok: false, status: 403, reason: 'Host not allowed' };
  if (!originAllowed(req.headers.origin, auth.port)) return { ok: false, status: 403, reason: 'Origin not allowed' };
  if (!hasValidCookie(req.headers.cookie, auth)) return { ok: false, status: 401, reason: 'No valid session cookie' };
  return { ok: true };
}
