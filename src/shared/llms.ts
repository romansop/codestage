// The agent guide served at /llms.txt (AGT-5). One text, built from the skill (which holds the element
// reference of the registry, AGT-2), the shared shortcut table, and the example demo. No project data.
import { SHORTCUTS } from './shortcuts';

export interface LlmsInput {
  /** The text of skill/SKILL.md, with its YAML front matter. */
  skill: string;
  /** The text of examples/demo.mdx. */
  example: string;
  /** For example "0.1.0 (commit 1f4792cf7cef)". */
  version: string;
}

/** Commands and options of the command line (CLI-1 … 9). A test compares them with src/cli/main.ts. */
export const CLI_REFERENCE: { usage: string; does: string; options: [string, string][] }[] = [
  {
    usage: 'codestage <file>',
    does: 'Present mode: start the server on 127.0.0.1, print the address, and open the browser. The page reloads when the demo file or a referenced file changes',
    options: [
      ['--port <n>', 'Port (default 4400). The next free port is used when it is in use'],
      ['--no-open', 'Do not open the browser'],
      ['--locked', 'Turn off editable commands and terminals'],
      ['--editor <name>', 'Editor for "open in editor": vscode (default), cursor, idea, or a URL template with {file} and {line}'],
    ],
  },
  {
    usage: 'codestage check <file>',
    does: 'Validate the file and every reference without running a command. Exit code 1 when there are errors',
    options: [['--json', 'Print the diagnostics as JSON']],
  },
  {
    usage: 'codestage rehearse <file>',
    does: 'Run the setup commands, then each run block in file order; record the output for the meeting. Exit code 0 only when all runs pass',
    options: [
      ['--only <id>', 'Run one block'],
      ['--no-setup', 'Skip the setup commands'],
      ['--json', 'Print the report as JSON'],
    ],
  },
  {
    usage: 'codestage elements [name]',
    does: 'Print the reference of all elements, or of one element',
    options: [['--json', 'Print the reference as JSON']],
  },
  {
    usage: 'codestage init [file]',
    does: 'Write a template demo (default demo.mdx). Never overwrites a file. Adds .codestage/ to .gitignore',
    options: [],
  },
  {
    usage: 'codestage skill',
    does: 'Print the agent skill, or install it into a project',
    options: [['--install [folder]', 'Copy the skill into this folder (default .claude/skills/codestage)']],
  },
];

/** Sections of the skill that an agent needs first; they move up, right after "Steps". */
const FIRST = ['When to use', 'Steps', 'Template', 'Common mistakes'];

function skillBody(skill: string): string {
  // Drop the YAML front matter and the first heading with its paragraph: the guide has its own.
  let body = skill.replace(/^---\n[\s\S]*?\n---\n/, '');
  const at = body.indexOf('\n## ');
  if (at >= 0) body = body.slice(at + 1);
  // Split at level-2 headings outside fenced code; a "## " line inside a fence stays in its section.
  const sections: string[] = [];
  let fence: string | null = null;
  for (const line of body.split('\n')) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (f) {
      if (fence === null) fence = f;
      else if (f.length >= fence.length && f[0] === fence[0]) fence = null;
    }
    if (fence === null && line.startsWith('## ')) sections.push(line);
    else if (sections.length) sections[sections.length - 1] += '\n' + line;
  }
  const title = (s: string) => s.slice(3, s.indexOf('\n') < 0 ? undefined : s.indexOf('\n')).trim();
  const first = FIRST.map((t) => sections.find((s) => title(s) === t)).filter((s): s is string => !!s);
  const rest = sections.filter((s) => !first.includes(s));
  return [...first, ...rest].map((s) => s.trim()).join('\n\n');
}

function cliSection(): string {
  const out = ['## Command line', '', 'Install once from the git repository: `git clone`, `npm install`, `npm link`. Then:', ''];
  for (const c of CLI_REFERENCE) {
    out.push(`### \`${c.usage}\``, '', c.does + '.', '');
    for (const [flag, text] of c.options) out.push(`- \`${flag}\`: ${text}.`);
    if (c.options.length) out.push('');
  }
  out.push('`--help` works for each command. `--version` prints the version and the git commit.');
  return out.join('\n');
}

function keysSection(): string {
  const out = [
    '## Presenting',
    '',
    'The presenter controls the demo with these keys. Write slides so that each step and each run makes sense in this flow.',
    '',
    '| Keys | Action |',
    '|---|---|',
  ];
  for (const r of SHORTCUTS) out.push(`| ${r.keys.map((k) => '`' + k.replace(/\|/g, '\\|') + '`').join(', ')} | ${r.action} |`);
  out.push(
    '',
    '- **Views.** The slide view shows one slide. The scroll view shows all slides and all steps as one document, with an outline. The overview shows every slide as a small card; it draws no diagram and starts no command.',
    '- **Presenter window** (`p`): the notes of the slide (`<Notes>`), the next step or slide, a timer, and the clock. It follows the main window, and the main window follows it.',
    '- **Runs.** No command starts without an action of the presenter: a click on Run, the key `r`, or Enter in a terminal. A fixed run executes the command of the demo file. An `editable` run lets the presenter change the command first; `--locked` turns this off.',
    '- **Recordings.** When a run fails or times out in the meeting, a banner offers the recording that `rehearse` saved. A shown recording is marked "Recorded". Recordings live in `.codestage/` next to the demo file; keep that folder out of git.',
    '- **Full screen** (`f`) works for every framed block. Diagrams and images get pan (drag) and zoom (wheel) there.',
    '- **Open in editor.** Code blocks, diffs, references, and images have a control that opens the file in the editor of `--editor`.',
  );
  return out.join('\n');
}

const OUTPUT_SECTION = `## Output viewer

After a run ends, Codestage reads its standard output (colour codes removed) and selects the first view:

| Output | View |
|---|---|
| A JSON list whose items are all objects | Table: one row per object, one column per key, sortable, with search |
| Another JSON object or list | Tree: the first two levels open, values coloured by type |
| Two or more lines, each a JSON object (JSON Lines) | Log: time, level, and message columns, a filter by text and by level |
| Anything else | Text, with terminal colours |

- \`view=table|json|log|text\` on a \`run\` or \`output\` block sets the first view. The presenter can switch to every valid view and to the raw text.
- The text view shows standard output and standard error in order of arrival; standard error has a different tint. The table, tree, and log views show standard output, with a section that expands to show standard error. The header shows the exit code and the duration.
- To get a table from a JSON file, print the list: \`jq .items data/report.json\`, or use \`output view=table file=…\` when the file is a list.
- Design commands for the audience: prefer \`--json\` output of the application, and commands that end within seconds.`;

const LIMITS_SECTION = `## Limits and safety

- **Time:** each run stops after \`timeout\` seconds (front matter, default 120; \`timeout=\` per block). The process group gets SIGTERM, then SIGKILL after 3 seconds.
- **Output:** at most 5 MB per run; Codestage discards the rest and shows a "truncated" notice.
- **Code blocks:** more than 40 shown lines gives a warning; use \`symbol=\` or a shorter \`lines=\`.
- **Images:** PNG, JPEG, GIF, SVG, WebP from the project; over 2 MB gives a warning, over 10 MB is an error.
- **No network:** the page loads nothing from another machine. Web image addresses are an error.
- **Secrets:** Codestage masks values of secret-like variables from \`envFile\` and \`env\` (names with TOKEN, SECRET, PASSWORD, KEY, CREDENTIAL), common token formats, and the \`mask\` patterns, before output reaches the page or a recording.
- **The file is data:** no JavaScript, no \`import\`, no \`{expressions}\`. Commands run with the rights of the presenter, so write only commands that are safe to run on the presenter's machine.
- **Terminal:** the \`terminal\` block needs the optional library node-pty. Without it, the block shows its command and a note; all other blocks work.`;

export function buildLlmsTxt(input: LlmsInput): string {
  const head = `# Codestage

> Codestage renders one Markdown demo file (\`.mdx\`) as a sprint demo presentation in the browser: real code read from project files by symbol, git diffs, Mermaid diagrams, pictures, tables, live command runs with table, tree, and log views, and an interactive terminal. This file is the complete guide for an AI agent that writes such a demo.

Codestage ${input.version}.

## How to use this guide

- You fetched this guide from a running Codestage server. The presenter sees the demo in the browser at the same address, without \`/llms.txt\`. The server reloads the page each time the demo file or a referenced file changes: edit the file, and the slide updates.
- Read the whole guide once. Then follow the steps in "Steps": collect the changes, write the file, run \`codestage check <file>\` until there are no errors, run \`codestage rehearse <file>\`.
- Write the demo file with your own file tools. The server has no API to write files, and the guide holds no data of the current project: read the project yourself.
- \`codestage elements <name>\` prints the reference of one element; it is the same as the "Element reference" below.

Contents: When to use · Steps · Template · Common mistakes · Choosing elements · Format rules (with What symbol= shows, What check does, What a diff shows, Front matter) · Element reference · Command line · Presenting · Output viewer · Limits and safety · Complete example.`;

  const example = `## Complete example

The example demo of the Codestage repository (\`examples/demo.mdx\`). Its \`root\` points at a small Python application.

\`\`\`\`\`mdx
${input.example.trim()}
\`\`\`\`\``;

  return [head, skillBody(input.skill), cliSection(), keysSection(), OUTPUT_SECTION, LIMITS_SECTION, example].join('\n\n') + '\n';
}
