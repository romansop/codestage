// The agent guide (AGT-5): built once from files of the installation, never from the project.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLlmsTxt } from '../shared/llms';
import { packageRoot, versionInfo } from './paths';

let cached: string | null = null;

export function skillFile(): string {
  return join(packageRoot(), 'skill', 'SKILL.md');
}

function read(path: string): string {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

export function agentGuide(): string {
  if (cached) return cached;
  const v = versionInfo();
  cached = buildLlmsTxt({
    skill: read(skillFile()),
    example: read(join(packageRoot(), 'examples', 'demo.mdx')),
    version: `${v.version} (commit ${v.commit ?? 'unknown'})`,
  });
  return cached;
}
