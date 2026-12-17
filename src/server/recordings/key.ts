// Recording key (A-13): "<block ID or auto>-<first 12 hex digits of SHA-256(command + NUL + cwd)>".
import { createHash } from 'node:crypto';

export function recordingKey(blockId: string | undefined, command: string, cwd: string): string {
  const hash = createHash('sha256').update(command).update('\0').update(cwd).digest('hex').slice(0, 12);
  return `${blockId ?? 'auto'}-${hash}`;
}
