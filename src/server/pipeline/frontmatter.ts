// Front matter (FMT-3): YAML at the start of the file. All fields optional; an unknown field is an error.
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Diagnostic, FrontMatter } from '../../shared/model';

const schema = z.strictObject({
  title: z.string().min(1).optional(),
  root: z.string().min(1).optional(),
  cwd: z.string().min(1).optional(),
  venv: z.string().min(1).optional(),
  env: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  envFile: z.string().min(1).optional(),
  shell: z.string().min(1).optional(),
  timeout: z.number().int().min(1).max(86400).optional(),
  setup: z.union([z.string(), z.array(z.string().min(1))]).optional(),
  mask: z.array(z.string().min(1)).optional(),
  theme: z.enum(['auto', 'light', 'dark']).optional(),
});

export const FRONT_MATTER_FIELDS = Object.keys(schema.shape);

export const DEFAULT_FRONT_MATTER: FrontMatter = {
  cwd: '.',
  env: {},
  shell: 'bash',
  timeout: 120,
  setup: [],
  mask: [],
  theme: 'auto',
};

export function readFrontMatter(yamlText: string | null, startLine: number): { fm: FrontMatter; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  if (yamlText === null) return { fm: { ...DEFAULT_FRONT_MATTER }, diagnostics };
  let raw: unknown;
  try {
    raw = parseYaml(yamlText) ?? {};
  } catch (e) {
    const err = e as { message?: string; linePos?: { line: number; col: number }[] };
    const pos = err.linePos?.[0];
    diagnostics.push({
      severity: 'error',
      rule: 'frontmatter',
      message: `Front matter is not valid YAML: ${(err.message ?? String(e)).split('\n')[0]}`,
      hint: 'Write each field as "name: value" on its own line, between the two --- lines.',
      line: startLine + (pos?.line ?? 1),
      column: pos?.col ?? 1,
    });
    return { fm: { ...DEFAULT_FRONT_MATTER }, diagnostics };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    diagnostics.push({
      severity: 'error',
      rule: 'frontmatter',
      message: 'Front matter must be a map of fields',
      hint: `Valid fields: ${FRONT_MATTER_FIELDS.join(', ')}.`,
      line: startLine + 1,
      column: 1,
    });
    return { fm: { ...DEFAULT_FRONT_MATTER }, diagnostics };
  }
  const result = schema.safeParse(raw);
  const lineOfKey = (key: string | undefined) => {
    if (!key) return startLine + 1;
    const idx = yamlText.split('\n').findIndex((l) => l.startsWith(`${key}:`));
    return startLine + 1 + Math.max(0, idx);
  };
  if (!result.success) {
    for (const issue of result.error.issues) {
      let key = typeof issue.path[0] === 'string' ? issue.path[0] : undefined;
      let message: string;
      let hint: string | undefined;
      if (issue.code === 'unrecognized_keys') {
        key = issue.keys[0];
        message = `Unknown front matter field "${issue.keys.join('", "')}"`;
        hint = `Valid fields: ${FRONT_MATTER_FIELDS.join(', ')}.`;
      } else {
        message = `Front matter field "${issue.path.join('.')}": ${issue.message}`;
        hint = fieldHint(key);
      }
      diagnostics.push({ severity: 'error', rule: 'frontmatter', message, hint, line: lineOfKey(key), column: 1 });
    }
  }
  const data = result.success ? result.data : (raw as Record<string, unknown>);
  const fm: FrontMatter = { ...DEFAULT_FRONT_MATTER };
  const str = (v: unknown) => (typeof v === 'string' && v.length > 0 ? v : undefined);
  fm.title = str(data.title);
  fm.root = str(data.root);
  fm.cwd = str(data.cwd) ?? '.';
  fm.venv = str(data.venv);
  fm.envFile = str(data.envFile);
  fm.shell = str(data.shell) ?? 'bash';
  if (typeof data.timeout === 'number' && Number.isInteger(data.timeout) && data.timeout > 0) fm.timeout = data.timeout;
  if (data.env && typeof data.env === 'object') {
    for (const [k, v] of Object.entries(data.env as Record<string, unknown>)) {
      if (['string', 'number', 'boolean'].includes(typeof v)) fm.env[k] = String(v);
    }
  }
  if (typeof data.setup === 'string') fm.setup = [data.setup];
  else if (Array.isArray(data.setup)) fm.setup = data.setup.filter((s): s is string => typeof s === 'string');
  if (Array.isArray(data.mask)) fm.mask = data.mask.filter((s): s is string => typeof s === 'string');
  if (data.theme === 'light' || data.theme === 'dark' || data.theme === 'auto') fm.theme = data.theme;
  for (const [i, pattern] of fm.mask.entries()) {
    try {
      new RegExp(pattern, 'g');
    } catch (e) {
      diagnostics.push({
        severity: 'error',
        rule: 'frontmatter',
        message: `Mask pattern ${i + 1} is not a valid regular expression: ${(e as Error).message}`,
        hint: 'Write a JavaScript regular expression without slashes, for example "sk-[A-Za-z0-9]{20,}".',
        line: lineOfKey('mask'),
        column: 1,
      });
    }
  }
  return { fm, diagnostics };
}

function fieldHint(key: string | undefined): string | undefined {
  switch (key) {
    case 'timeout':
      return 'timeout is a whole number of seconds, for example "timeout: 60".';
    case 'setup':
      return 'setup is a list of commands: one "- command" line per command.';
    case 'mask':
      return 'mask is a list of regular expressions: one "- pattern" line per pattern.';
    case 'env':
      return 'env is a map: one "NAME: value" line per variable, indented below "env:".';
    case 'theme':
      return 'theme is auto, light, or dark.';
    default:
      return undefined;
  }
}

/** Project root (FMT-3): front matter `root` relative to the demo file; else the nearest parent with .git; else the demo folder. */
export function projectRoot(demoFile: string, fmRoot: string | undefined): string {
  const demoDir = dirname(resolve(demoFile));
  if (fmRoot) return resolve(demoDir, fmRoot);
  let dir = demoDir;
  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return demoDir;
    dir = parent;
  }
}
