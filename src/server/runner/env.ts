// Environment of a run (RUN-2, RUN-3, RUN-4): process env, then defaults, then envFile, then env, then venv.
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { parse as parseDotenv } from 'dotenv';
import type { FrontMatter } from '../../shared/model';

export const SECRET_NAME = /TOKEN|SECRET|PASSWORD|PASSWD|PWD|KEY|CREDENTIAL/i;

export function readEnvFile(root: string, envFile: string | undefined): { vars: Record<string, string>; error?: string } {
  if (!envFile) return { vars: {} };
  const abs = resolve(root, envFile);
  if (!existsSync(abs)) return { vars: {}, error: `envFile not found: ${envFile}` };
  try {
    return { vars: parseDotenv(readFileSync(abs)) };
  } catch (e) {
    return { vars: {}, error: `Cannot read envFile ${envFile}: ${(e as Error).message}` };
  }
}

export interface EnvInput {
  fm: FrontMatter;
  root: string;
  envFileVars: Record<string, string>;
  /** False for terminals: the shell sets its own colour support (A-11). */
  forceColor?: boolean;
  base?: NodeJS.ProcessEnv;
}

export function buildEnv(input: EnvInput): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...(input.base ?? process.env) };
  env.PYTHONUNBUFFERED = '1';
  if (input.forceColor !== false) env.FORCE_COLOR = '1';
  Object.assign(env, input.envFileVars);
  Object.assign(env, input.fm.env);
  if (input.fm.venv) {
    const venv = resolve(input.root, input.fm.venv);
    env.VIRTUAL_ENV = venv;
    env.PATH = [join(venv, 'bin'), env.PATH ?? ''].filter(Boolean).join(delimiter);
    delete env.PYTHONHOME;
  }
  return env;
}

/** Values to mask: secret-looking variables of envFile and env with at least 6 characters (A-14). */
export function secretValues(fm: FrontMatter, envFileVars: Record<string, string>): string[] {
  const out = new Set<string>();
  for (const [k, v] of [...Object.entries(envFileVars), ...Object.entries(fm.env)]) {
    if (SECRET_NAME.test(k) && v.length >= 6) out.add(v);
  }
  return [...out];
}
