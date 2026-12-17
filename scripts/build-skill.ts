// Writes the element reference of skill/SKILL.md from the registry (AGT-2, A-5).
// Usage: npm run skill:build. A test fails when the file differs from the registry.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { skillWithReference } from '../src/shared/registry/skill';

const path = join(import.meta.dirname, '..', 'skill', 'SKILL.md');
const before = readFileSync(path, 'utf8');
const after = skillWithReference(before);
if (after !== before) {
  writeFileSync(path, after);
  console.log('skill/SKILL.md: element reference updated');
} else {
  console.log('skill/SKILL.md: element reference is current');
}
