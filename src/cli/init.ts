// codestage init (CLI-7) and codestage skill (CLI-8).
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { packageRoot } from '../server/paths';

/**
 * The template has the standard sections of a sprint demo: goal, what changed, architecture, live demo,
 * next steps. It uses no project file, so it passes check in any folder; the notes say what to replace.
 */
export const TEMPLATE = `---
title: Sprint demo
---

# Sprint demo

Team · sprint · date

- Goal of the sprint, in one line
- Why it matters for the users

<Notes>
Replace the text of each slide. Run "codestage check" after each change: it shows the line and a hint for each problem.
</Notes>

---

# What changed

- The first change
- The second change

\`\`\`run id=history title="Recent commits"
git log --oneline -5
\`\`\`

<Notes>
Show the changes of the sprint with a diff block: a fence "diff range=main..HEAD", then an empty closing fence.
</Notes>

---

# How it works

\`\`\`mermaid
flowchart LR
  Input --> App[Your application] --> Output
\`\`\`

<Notes>
Show real code with a code block: a fence "code file=path/to/module.py symbol=Class.method", then an empty closing fence. Codestage reads the code from the file when the demo opens.
</Notes>

---

# Live demo

\`\`\`run id=live title="Replace with a command of your application"
python3 --version
\`\`\`

<Callout type="info" title="Before the meeting">
Run "codestage rehearse" on this file. It runs each command and records the output, so a failure in the meeting has a fallback.
</Callout>

---

# Next steps

- The next step
- A question for the audience
`;

export function runInit(file: string): number {
  const abs = resolve(file);
  if (existsSync(abs)) {
    process.stderr.write(`codestage: ${file} exists. init does not overwrite a file; give another name: codestage init other.mdx\n`);
    return 1;
  }
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, TEMPLATE);
  // Recordings stay out of git (R-7).
  const gitignore = join(dirname(abs), '.gitignore');
  const has = existsSync(gitignore) && readFileSync(gitignore, 'utf8').split(/\r?\n/).some((l) => l.trim() === '.codestage/' || l.trim() === '.codestage');
  if (!has) {
    const prefix = existsSync(gitignore) && !readFileSync(gitignore, 'utf8').endsWith('\n') ? '\n' : '';
    appendFileSync(gitignore, `${prefix}# Codestage recordings\n.codestage/\n`);
  }
  const shown = relative(process.cwd(), abs) || abs;
  process.stdout.write(
    [
      `Wrote ${shown}.`,
      has ? '' : `Added .codestage/ to ${relative(process.cwd(), gitignore) || gitignore}, so that recordings stay out of git.`,
      '',
      'Next:',
      `  codestage check ${shown}      validate the file`,
      `  codestage ${shown}            present it in the browser`,
      `  codestage rehearse ${shown}   run each command and record the output`,
      '',
    ]
      .filter((l, i) => l !== '' || i > 1)
      .join('\n'),
  );
  return 0;
}

export function skillFile(): string {
  return join(packageRoot(), 'skill', 'SKILL.md');
}

export function runSkill(flags: { install?: string | boolean }): number {
  const src = skillFile();
  if (!existsSync(src)) {
    process.stderr.write(`codestage: the skill file is missing: ${src}\n`);
    return 1;
  }
  if (flags.install === undefined || flags.install === false) {
    process.stdout.write(readFileSync(src, 'utf8'));
    return 0;
  }
  const folder = resolve(typeof flags.install === 'string' ? flags.install : join('.claude', 'skills', 'codestage'));
  mkdirSync(folder, { recursive: true });
  const dest = join(folder, 'SKILL.md');
  const existed = existsSync(dest);
  copyFileSync(src, dest);
  process.stdout.write(`${existed ? 'Updated' : 'Installed'} the Codestage skill: ${relative(process.cwd(), dest) || dest}\n`);
  return 0;
}
