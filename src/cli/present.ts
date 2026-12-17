import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { startPresent } from '../server/present';

export interface PresentFlags {
  port: number;
  open: boolean;
  locked?: boolean;
  editor: string;
  dev?: boolean;
}

export async function presentCommand(file: string, flags: PresentFlags): Promise<void> {
  const path = resolve(file);
  if (!existsSync(path)) {
    process.stderr.write(`codestage: file not found: ${file}\n`);
    process.exit(1);
  }
  const dev = flags.dev || process.env.CODESTAGE_DEV === '1';
  const server = await startPresent({
    file: path,
    port: flags.port,
    locked: !!flags.locked,
    editor: flags.editor,
    dev,
  });
  if (server.port !== flags.port) {
    process.stdout.write(`Port ${flags.port} is in use; using port ${server.port}.\n`);
  }
  const guide = `${new URL(server.url).origin}/llms.txt`;
  process.stdout.write(
    `Codestage is running. Open this address:\n\n  ${server.url}\n\nGuide for AI agents (no sign-in needed):\n\n  ${guide}\n\nPress Ctrl+C to stop.\n`,
  );
  if (flags.open) {
    try {
      const { default: open } = await import('open');
      await open(server.url);
    } catch {
      process.stdout.write('Could not open the browser. Open the address above by hand.\n');
    }
  }
  let closing = false;
  const stop = async () => {
    if (closing) return;
    closing = true;
    await server.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
