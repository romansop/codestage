// The element registry: the single definition of each element (D-5).
// Validation, `codestage elements`, the agent skill, and the browser component map all come from here.
import type { AttrDef, ElementDef } from './types';

const FENCE = '```';

const id: AttrDef = { type: 'id', description: 'Block ID. Must be unique in the file. Default: s<slide>-<type><n>' };
const title: AttrDef = { type: 'text', description: 'Header text' };
const view: AttrDef = {
  type: 'enum',
  values: ['auto', 'text', 'json', 'table', 'log'],
  default: 'auto',
  description: 'First view of the output',
};

export const BLOCK_TYPES = ['code', 'diff', 'mermaid', 'run', 'terminal', 'output'] as const;
export type ReservedBlockType = (typeof BLOCK_TYPES)[number];

export const ELEMENTS: readonly ElementDef[] = [
  {
    name: 'snippet',
    kind: 'block',
    summary: 'Code written in the demo file, with syntax highlighting. Any fence language that is not a reserved block type',
    spec: ['FMT-7', 'EL-SNIP-1', 'EL-SNIP-2'],
    attributes: {
      title,
      highlight: { type: 'lines', description: 'Line set to emphasise. Line 1 is the first line of the snippet' },
      numbers: { type: 'flag', description: 'Show line numbers' },
      id,
    },
    body: 'required',
    bodyDescription: 'The code',
    rules: [
      'The first word of the fence is the language: python, yaml, json, bash, ts, …',
      'Python, YAML, JSON, Markdown, shell, and diff are always available',
    ],
    example: `${FENCE}python title="Retry with backoff" highlight=2-3
for attempt in range(max_tries):
    delay = base * 2 ** attempt
    time.sleep(delay)
${FENCE}`,
  },
  {
    name: 'code',
    kind: 'block',
    summary: 'Code read from a project file at render time. Use it instead of copying code',
    spec: ['EL-CODE-1', 'EL-CODE-2', 'EL-CODE-3', 'EL-CODE-4', 'EL-CODE-5', 'EL-CODE-6', 'EL-CODE-7', 'EL-CODE-8', 'EL-CODE-9'],
    attributes: {
      file: { type: 'path', required: true, description: 'Path of the source file, relative to the project root' },
      lines: { type: 'lines', description: 'One continuous line range to show, for example 40-72' },
      symbol: {
        type: 'text',
        description:
          'Part to show by name. Python: Class.method or function. YAML/JSON: key path such as services.api.env (numbers select list items from 0). Markdown: heading text',
      },
      highlight: { type: 'lines', description: 'Line set to emphasise. Numbers are line numbers of the file' },
      mark: { type: 'text', description: 'Emphasise each shown line that contains this text' },
      lang: { type: 'text', description: 'Language for highlighting. Default: from the file extension' },
      title: { type: 'text', description: 'Header text. Default: the path and the line range' },
      id,
    },
    body: 'none',
    rules: [
      'The body must be empty: write the opening and the closing fence on two lines',
      'Use lines or symbol, not both. Without both, the full file shows',
      'Prefer symbol: it stays correct when lines move',
      'More than 40 lines gives a warning: it does not fit on a slide',
    ],
    example: `${FENCE}code file=src/importer/retry.py symbol=RetryPolicy.backoff mark="2 **"
${FENCE}`,
  },
  {
    name: 'diff',
    kind: 'block',
    summary: 'Changes from git, or a literal unified diff, in a diff viewer',
    spec: ['EL-DIFF-1', 'EL-DIFF-2', 'EL-DIFF-3', 'EL-DIFF-4'],
    attributes: {
      range: { type: 'text', description: 'Git revision range, for example main..HEAD or HEAD~1' },
      file: { type: 'text', description: 'Path, or paths separated by commas. Limits the diff to these files' },
      view: { type: 'enum', values: ['unified', 'split'], default: 'unified', description: 'Diff layout' },
      context: { type: 'integer', min: 0, max: 1000, default: '3', description: 'Unchanged lines around each change' },
      title,
      id,
    },
    body: 'optional',
    bodyDescription: 'A literal unified diff. Use either range or a body',
    rules: ['With range, the body must be empty', 'A range that starts with "-" is an error'],
    example: `${FENCE}diff range=main..HEAD file=src/importer/retry.py view=split
${FENCE}`,
  },
  {
    name: 'mermaid',
    kind: 'block',
    summary: 'Diagram in Mermaid syntax (flowchart, sequenceDiagram, classDiagram, …)',
    spec: ['EL-MMD-1', 'EL-MMD-2', 'EL-MMD-3'],
    attributes: { title, id },
    body: 'required',
    bodyDescription: 'Mermaid source',
    example: `${FENCE}mermaid title="Import flow"
flowchart LR
  CLI --> Importer --> Queue
${FENCE}`,
  },
  {
    name: 'run',
    kind: 'block',
    summary: 'A command that the presenter runs live. Output shows as text, JSON tree, table, or log',
    spec: ['EL-RUN-1', 'EL-RUN-2', 'EL-RUN-3', 'EL-RUN-4', 'EL-RUN-5'],
    attributes: {
      editable: { type: 'flag', description: 'The presenter can change the command on the page' },
      cwd: { type: 'path', description: 'Working directory, relative to the project root. Default: front matter cwd' },
      timeout: { type: 'integer', min: 1, max: 86400, description: 'Time limit in seconds. Default: front matter timeout' },
      expect: { type: 'integer', min: 0, max: 255, default: '0', description: 'Expected exit code' },
      view,
      title,
      id,
    },
    body: 'required',
    bodyDescription: 'The command. More than one line runs as one shell script',
    rules: [
      'Use expect=<code> when the demo shows a failure on purpose',
      'Commands that print JSON show as a tree; a list of objects shows as a table; JSON Lines show as a log',
    ],
    example: `${FENCE}run editable cwd=services/importer
python -m importer sync --dry-run --json
${FENCE}`,
  },
  {
    name: 'terminal',
    kind: 'block',
    summary: 'An interactive shell in the slide. The body is typed into the prompt; the presenter presses Enter',
    spec: ['EL-TERM-1', 'EL-TERM-2', 'EL-TERM-3', 'EL-TERM-4', 'EL-TERM-5'],
    attributes: {
      cwd: { type: 'path', description: 'Working directory, relative to the project root. Default: front matter cwd' },
      shell: { type: 'text', description: 'Shell program. Default: $SHELL' },
      rows: { type: 'integer', min: 4, max: 60, default: '16', description: 'Height in text rows' },
      title,
      id,
    },
    body: 'optional',
    bodyDescription: 'Text typed into the prompt without Enter',
    example: `${FENCE}terminal cwd=services/importer rows=12
python -m importer --help
${FENCE}`,
  },
  {
    name: 'output',
    kind: 'block',
    summary: 'Static data in the output viewer: from the body or from a file. YAML files show as a tree or a table',
    spec: ['EL-OUT-1', 'EL-OUT-2', 'EL-OUT-3'],
    attributes: {
      file: { type: 'path', description: 'Path of a file to show. Without it, the body is the content' },
      view,
      title,
      id,
    },
    body: 'optional',
    bodyDescription: 'The content, when there is no file',
    rules: ['Use either file or a body'],
    example: `${FENCE}output view=table file=out/report.json
${FENCE}`,
  },
  {
    name: 'Columns',
    kind: 'component',
    summary: 'Places 2 to 4 Col children side by side',
    spec: ['EL-COL-1'],
    attributes: { widths: { type: 'ratio', description: 'Width ratio, for example "2:1". Default: equal widths' } },
    body: 'required',
    children: ['Col'],
    childCount: { min: 2, max: 4 },
    rules: ['Put an empty line after <Col> and before </Col> when the column contains Markdown or blocks'],
    example: `<Columns widths="2:1">
  <Col>

  ${FENCE}code file=src/app.py symbol=main
  ${FENCE}

  </Col>
  <Col>

  Text for the right column.

  </Col>
</Columns>`,
  },
  {
    name: 'Col',
    kind: 'component',
    summary: 'One column of Columns',
    spec: ['EL-COL-1'],
    attributes: {},
    body: 'optional',
    parents: ['Columns'],
    example: `<Col>

Column content.

</Col>`,
  },
  {
    name: 'Tabs',
    kind: 'component',
    summary: 'Shows one Tab at a time, with a tab bar. The first tab is active at the start',
    spec: ['EL-TABS-1'],
    attributes: {},
    body: 'required',
    children: ['Tab'],
    childCount: { min: 1, max: 12 },
    example: `<Tabs>
  <Tab label="Before">

  ${FENCE}python
  retry()
  ${FENCE}

  </Tab>
  <Tab label="After">

  ${FENCE}python
  retry(backoff=True)
  ${FENCE}

  </Tab>
</Tabs>`,
  },
  {
    name: 'Tab',
    kind: 'component',
    summary: 'One tab of Tabs',
    spec: ['EL-TABS-1'],
    attributes: { label: { type: 'text', required: true, description: 'Text on the tab' } },
    body: 'optional',
    parents: ['Tabs'],
    example: `<Tab label="Before">

Content.

</Tab>`,
  },
  {
    name: 'Step',
    kind: 'component',
    summary: 'Hides its content until the presenter advances. Steps appear in document order',
    spec: ['EL-STEP-1'],
    attributes: {},
    body: 'required',
    example: `<Step>

- Shown after one "next"

</Step>`,
  },
  {
    name: 'Callout',
    kind: 'component',
    summary: 'A highlighted box',
    spec: ['EL-CALL-1'],
    attributes: {
      type: {
        type: 'enum',
        values: ['info', 'success', 'warning', 'danger'],
        default: 'info',
        description: 'Colour and icon',
      },
      title: { type: 'text', description: 'Bold first line' },
    },
    body: 'optional',
    example: `<Callout type="warning" title="Breaking change">
The --force flag is gone.
</Callout>`,
  },
  {
    name: 'Ref',
    kind: 'component',
    summary: 'Inline reference to source code: a chip that opens the code in an overlay',
    spec: ['EL-REF-1', 'EL-REF-2'],
    attributes: {
      file: { type: 'path', required: true, description: 'Path of the source file, relative to the project root' },
      line: { type: 'integer', min: 1, max: 10_000_000, description: 'One line' },
      lines: { type: 'lines', description: 'One continuous line range' },
      symbol: { type: 'text', description: 'Part by name, as for the code block' },
      label: { type: 'text', description: 'Text of the chip. Default: path and line' },
    },
    body: 'none',
    inline: true,
    rules: ['Write it as a self-closing tag inside a sentence: <Ref file="a.py" symbol="main" />'],
    example: `The delay is computed in <Ref file="src/importer/retry.py" symbol="RetryPolicy.backoff" />.`,
  },
  {
    name: 'Notes',
    kind: 'component',
    summary: 'Speaker notes. Only the presenter window shows them',
    spec: ['EL-NOTES-1'],
    attributes: {},
    body: 'optional',
    example: `<Notes>
Mention ticket IMP-311 here.
</Notes>`,
  },
  {
    name: 'image',
    kind: 'markdown',
    summary: 'A picture from a project file, for example a screenshot, in Markdown image syntax',
    syntax: '![alt text](path "title")',
    spec: ['EL-IMG-1', 'EL-IMG-2', 'EL-IMG-3', 'EL-IMG-4', 'EL-IMG-5'],
    attributes: {},
    body: 'none',
    rules: [
      'The path is relative to the project root, like file= of a code block',
      'Types: PNG, JPEG, GIF, SVG, WebP. Over 2 MB gives a warning; over 10 MB is an error',
      'An address of another machine (http:, https:, //) is an error: save the picture in the project',
      'Alone in its paragraph, the image shows as a block with a header and full screen (f). Inside a sentence, it shows at the height of the text',
      'The header shows the title, else the alt text. An image without alt text gives a warning',
      'Write the path in the image: a reference-style image (![alt][name]) is an error',
      'Give an SVG file width and height attributes, or a viewBox; the block scales the picture to the slide width at most',
    ],
    example: `![The import report after the sync](docs/report.png "Import report")`,
  },
  {
    name: 'table',
    kind: 'markdown',
    summary: 'A Markdown table in GitHub style, for comparisons and facts',
    syntax: '| Head | Head |, then |:---|---:|, then one line per row',
    spec: ['FMT-2'],
    attributes: {},
    body: 'none',
    rules: [
      'The second line separates the header from the rows: :--- aligns a column left, :---: centres it, ---: aligns it right',
      'Cells can hold bold, italic, inline code, links, and inline images. Write | in a cell as \\|',
      'A table works inside Columns, Tabs, and Step',
      'For data that a command prints, use a run block instead: a JSON list of objects shows as a table with search',
    ],
    example: `| Metric | Before | After |
|:---|---:|---:|
| Failed imports per day | 41 | 3 |
| Mean retry delay | 0 s | 1.5 s |`,
  },
];

/** HTML tags that are valid in the text (FMT-8). */
export const HTML_TAGS = ['br', 'kbd', 'sub', 'sup'] as const;

const byName = new Map(ELEMENTS.map((e) => [e.name, e]));

export function getElement(name: string): ElementDef | undefined {
  return byName.get(name);
}

export function isReservedBlockType(lang: string | null | undefined): lang is ReservedBlockType {
  return lang != null && (BLOCK_TYPES as readonly string[]).includes(lang);
}

export const COMPONENT_NAMES = ELEMENTS.filter((e) => e.kind === 'component').map((e) => e.name);
