---
name: codestage
description: Write sprint demo presentations as Codestage .mdx files. Use when the user asks for a demo, a sprint review presentation, or slides that show code, diagrams, and live command runs of a project. The demo refers to real project files and runs real commands; Codestage renders it in the browser.
---

# Codestage demo files

Codestage renders one `.mdx` file as a presentation in the browser. The demo shows real code from the project, diagrams, and live command runs. You write the file; the presenter runs it.

## When to use

- A sprint demo, a sprint review, or a walkthrough of a change.
- A presentation that must show code, configuration, diffs, diagrams, or command output of a project.

## Steps

1. **Collect the changes.** Read `git log` and `git diff` of the sprint, the changed files, and the commands of the application (`--help`). Find the commands of the application in its `--help` and its README; do not copy commands from the examples of this guide. **Run each command that you plan to show.** Use the program name that works on this machine (`python3` or `python`; with a virtual environment, set `venv` in the front matter). When a command fails and the failure is not the point of the demo, do not change the application code: tell the user the command, the error, and the file and line that cause it. It is a bug to fix before the meeting, not a slide. Show only commands that work, and say in a `<Callout>` or in `<Notes>` what is missing.
2. **Write the file**, for example `demos/sprint-42.mdx` (`codestage init <file>` writes a template). One slide per idea. Refer to code with `code` blocks and `symbol=`; do not copy code into the demo. `codestage elements <name>` prints the reference of one element.
3. **Run `codestage check <file>`.** Correct every error. Each diagnostic has a line, a rule, and a hint. Repeat until there are no errors.
4. **Run `codestage rehearse <file>`.** It runs the `setup` commands, then each `run` block in file order, and records the output in `.codestage/` next to the demo file. In the meeting, a block that fails offers this recording. Correct the commands that fail. Set `expect=<exit code>` only when the demo shows a failure on purpose (an error message, a refused input); never set it to make an unexpected failure pass. A run passes when its exit code equals `expect` (default 0): with `expect=2`, the report shows `pass` with exit 2. The exit code of `rehearse` is 0 only when all runs pass. Rehearse writes a `.gitignore` into `.codestage/`, so git ignores the recordings with no other step.
5. Tell the user to present with `codestage <file>`.

## Choosing elements

| To show | Use |
|---|---|
| What changed in the sprint | `diff range=main..HEAD` (with `file=` to limit it), or `view=split` for a side-by-side view |
| How the code works | `code file=… symbol=…` next to a `mermaid` diagram in `<Columns>` |
| A word in a sentence that points to code | `<Ref file=… symbol=… />` |
| The application at work | `run` with a command that ends. Prefer `--json` output: a JSON object shows as a tree, a list of objects as a table, JSON Lines as a log |
| A command that the audience may want changed (another input file, another flag) | `run editable`. Use it for one or two runs at most; fixed runs are safer |
| An interactive program, a prompt, a REPL | `terminal` (the body waits in the prompt; the presenter presses Enter). It can be off on some machines; then the block shows its body only |
| A screenshot of the application, a UI, or a chart | An image: `![What it shows](docs/screenshots/report.png "Title")`, alone in its paragraph. Save the picture in the project; web addresses are an error |
| A comparison, a list of facts, numbers by category | A Markdown table (GitHub style). `:---`, `:---:`, `---:` align a column left, centre, right |
| A data or configuration file as data | `output file=…` (JSON or YAML as a tree or a table), or `code file=… symbol=…` to show the text |
| Points that appear one by one | `<Step>`. A step can hold text, lists, and blocks |
| Before and after | `<Tabs>` with two `<Tab label=…>` |
| A warning, a result, a decision | `<Callout type=…>` |
| What the presenter says | `<Notes>`: only the presenter window shows it |

## Format rules

- The file is Markdown with GitHub extensions (tables, task lists), an optional YAML front matter, fenced blocks, and JSX-style component tags.
- **Slides:** a line `---` with an empty line before and after it separates slides. The first heading of a slide is its title.
- **Blocks** are fenced code blocks whose first word is `code`, `diff`, `mermaid`, `run`, `terminal`, or `output`. Attributes follow on the same line: `name=value`, `name="value with spaces"`, or a bare flag `editable`. Any other first word (`python`, `yaml`, `bash`, …) is a highlighted snippet.
- **Components** are tags: `<Columns>`, `<Col>`, `<Tabs>`, `<Tab label="…">`, `<Step>`, `<Callout>`, `<Ref … />`, `<Notes>`. Put an empty line after an opening tag and before a closing tag when the content is Markdown or a block.
- **No code in the file:** no `import`, no `export`, no `{expressions}`. An attribute in braces must be a literal: `line={51}`, `numbered={true}`.
- **`<` before a letter or digit starts a tag.** Write `List<int>` or `x<3` in inline code. `a < b` with spaces is fine. Only `<br>`, `<kbd>`, `<sub>`, `<sup>` are valid HTML tags; use Markdown for bold and italic.
- **Braces in text are plain text:** `returns {"ok": true}` needs no escape.
- **Paths** in `file=` are relative to the project root. The root is the front matter `root` (relative to the demo file, or absolute). Without it, the root is the nearest folder with `.git`, from the folder of the demo file upwards. A demo in `demos/` of a git project needs no `root`. Paths must stay inside the root. Commands also run in the root, unless `cwd` says otherwise.
- **Indentation:** blocks and text inside `<Col>`, `<Tab>`, `<Step>` can be indented; Codestage reads them the same way.
- **Slides without a heading** get the title "Slide N". Start each slide with a `#` heading.
- **Size of a slide:** one slide shows on one screen. Use at most two large blocks per slide, or two blocks in `<Columns>`. Large blocks are `code`, `diff`, `run`, `terminal`, `output`, `mermaid`, and an image alone in its paragraph. `check` does not count them: it cannot see the screen. Put more runs on more slides. A demo of 6 to 12 slides fits a sprint review of 10 to 15 minutes.
- **Block IDs:** set `id=` on `run` blocks that the presenter talks about, for stable recordings. IDs are unique.

### What `symbol=` shows

| File | `symbol=` | Shows |
|---|---|---|
| Python (`.py`) | `RetryPolicy`, `RetryPolicy.backoff`, `main` | The class, method, or function, from its first decorator to the end of its body |
| YAML, JSON | `retry`, `services.api.env`, `steps.1` | The key line and its full value. A number selects a list item, from 0. A key that contains a dot cannot be addressed; use `lines=` |
| Markdown (`.md`) | `"Usage"` | The heading and its section, with its subsections, up to the next heading of the same or a higher level. Upper and lower case are equal |

`mark="text"` emphasises each shown line that contains the text (plain text, not a pattern), for example `mark="2 **"` emphasises the line with `2 ** attempt`. `highlight=` emphasises lines by number. Other lines are dimmed.

### What `check` does

`check` parses the file, checks every element and attribute, reads every referenced file and symbol, and validates the Mermaid syntax. For a `diff` with `range=`, it runs `git diff`, so an unknown branch or revision is an error. It warns when a `highlight=` line is outside the shown part (`highlight-range`), when no shown line contains the `mark=` text (`mark-not-found`), and when a `code` block has more than 40 lines. It does not run commands and it does not draw anything: after `check` passes, open the demo (`codestage <file>`) and look at each slide. A wrong program name (`python` on a machine with only `python3`) shows only in `rehearse`.

Each diagnostic has the file, the line, the column, the severity, the message, the rule in brackets, and a hint. The last line counts them; the exit code is 1 when there is an error:

```text
demos/sprint.mdx:12:1: error: Unknown element <Colums> [unknown-element]
  hint: Valid components: Columns, Col, Tabs, Tab, Step, Callout, Ref, Notes. Did you mean <Columns>?

demos/sprint.mdx: 6 slides, 9 blocks, 1 error, 0 warnings
```

`check --json` prints the same as JSON: `{ "file", "root", "slides", "errors", "warnings", "diagnostics": [{ "severity", "rule", "message", "hint", "line", "column" }] }`.

### What a `diff` shows

`range=` takes any git revision range: `main..HEAD`, `main..feature`, `HEAD~3`, a commit. `main..HEAD` is the usual choice for the sprint branch; it compares with the branch that is checked out, so name the branch (`main..feature`) when another branch may be checked out at the meeting. `main...HEAD` (three dots) shows only the changes of the branch since it left `main`. The diff viewer shows changed, added, deleted, and renamed files; a rename shows the old and the new path. `file=` limits the diff to some paths. Without `file=`, all changed files show, with a file list: limit large diffs.

### Front matter

All fields are optional. An unknown field is an error.

```yaml
---
title: Sprint 42 — Importer retries   # default: first heading
root: ..                              # project root, relative to the demo file
cwd: services/importer                # default working directory of commands
venv: .venv                           # Python virtual environment for commands
env: { LOG_LEVEL: debug }             # environment variables for commands
envFile: .env                         # dotenv file; secret values are masked
shell: bash                           # shell for run blocks
timeout: 120                          # seconds per run
setup:                                # commands that rehearse runs first
  - python -m importer reset --fixtures
mask: ['sk-[A-Za-z0-9]{20,}']         # extra secret patterns
theme: auto                           # auto, light, or dark
---
```

## Element reference

<!-- elements: generated by "npm run skill:build" from the element registry; do not edit by hand -->

### snippet (any other fence language)

Code written in the demo file, with syntax highlighting. Any fence language that is not a reserved block type.

`` ```<language> [title=…] [highlight=…] [numbers] [id=…] ``

| Attribute | Type | Meaning |
|---|---|---|
| `title` | text | Header text. |
| `highlight` | line set | Line set to emphasise. Line 1 is the first line of the snippet. |
| `numbers` | flag | Show line numbers. |
| `id` | id | Block ID. Must be unique in the file. Default: s<slide>-<type><n>. |

Body: required — The code.
- The first word of the fence is the language: python, yaml, json, bash, ts, ….
- Python, YAML, JSON, Markdown, shell, and diff are always available.

````mdx
```python title="Retry with backoff" highlight=2-3
for attempt in range(max_tries):
    delay = base * 2 ** attempt
    time.sleep(delay)
```
````

### code

Code read from a project file at render time. Use it instead of copying code.

`` ```code file=… [lines=…] [symbol=…] [highlight=…] [mark=…] [lang=…] [title=…] [id=…] ``

| Attribute | Type | Meaning |
|---|---|---|
| `file` | path | Path of the source file, relative to the project root. Required. |
| `lines` | line set | One continuous line range to show, for example 40-72. |
| `symbol` | text | Part to show by name. Python: Class.method or function. YAML/JSON: key path such as services.api.env (numbers select list items from 0). Markdown: heading text. |
| `highlight` | line set | Line set to emphasise. Numbers are line numbers of the file. |
| `mark` | text | Emphasise each shown line that contains this text. |
| `lang` | text | Language for highlighting. Default: from the file extension. |
| `title` | text | Header text. Default: the path and the line range. |
| `id` | id | Block ID. Must be unique in the file. Default: s<slide>-<type><n>. |

Body: must be empty.
- The body must be empty: write the opening and the closing fence on two lines.
- Use lines or symbol, not both. Without both, the full file shows.
- Prefer symbol: it stays correct when lines move.
- More than 40 lines gives a warning: it does not fit on a slide.

````mdx
```code file=src/importer/retry.py symbol=RetryPolicy.backoff mark="2 **"
```
````

### diff

Changes from git, or a literal unified diff, in a diff viewer.

`` ```diff [range=…] [file=…] [view=…] [context=…] [title=…] [id=…] ``

| Attribute | Type | Meaning |
|---|---|---|
| `range` | text | Git revision range, for example main..HEAD or HEAD~1. |
| `file` | text | Path, or paths separated by commas. Limits the diff to these files. |
| `view` | unified, split | Diff layout. Default: unified. |
| `context` | number | Unchanged lines around each change. Default: 3. |
| `title` | text | Header text. |
| `id` | id | Block ID. Must be unique in the file. Default: s<slide>-<type><n>. |

Body: optional — A literal unified diff. Use either range or a body.
- With range, the body must be empty.
- A range that starts with "-" is an error.

````mdx
```diff range=main..HEAD file=src/importer/retry.py view=split
```
````

### mermaid

Diagram in Mermaid syntax (flowchart, sequenceDiagram, classDiagram, …).

`` ```mermaid [title=…] [id=…] ``

| Attribute | Type | Meaning |
|---|---|---|
| `title` | text | Header text. |
| `id` | id | Block ID. Must be unique in the file. Default: s<slide>-<type><n>. |

Body: required — Mermaid source.

````mdx
```mermaid title="Import flow"
flowchart LR
  CLI --> Importer --> Queue
```
````

### run

A command that the presenter runs live. Output shows as text, JSON tree, table, or log.

`` ```run [editable] [cwd=…] [timeout=…] [expect=…] [view=…] [title=…] [id=…] ``

| Attribute | Type | Meaning |
|---|---|---|
| `editable` | flag | The presenter can change the command on the page. |
| `cwd` | path | Working directory, relative to the project root. Default: front matter cwd. |
| `timeout` | number | Time limit in seconds. Default: front matter timeout. |
| `expect` | number | Expected exit code. Default: 0. |
| `view` | auto, text, json, table, log | First view of the output. Default: auto. |
| `title` | text | Header text. |
| `id` | id | Block ID. Must be unique in the file. Default: s<slide>-<type><n>. |

Body: required — The command. More than one line runs as one shell script.
- Use expect=<code> when the demo shows a failure on purpose.
- Commands that print JSON show as a tree; a list of objects shows as a table; JSON Lines show as a log.

````mdx
```run editable cwd=services/importer
python -m importer sync --dry-run --json
```
````

### terminal

An interactive shell in the slide. The body is typed into the prompt; the presenter presses Enter.

`` ```terminal [cwd=…] [shell=…] [rows=…] [title=…] [id=…] ``

| Attribute | Type | Meaning |
|---|---|---|
| `cwd` | path | Working directory, relative to the project root. Default: front matter cwd. |
| `shell` | text | Shell program. Default: $SHELL. |
| `rows` | number | Height in text rows. Default: 16. |
| `title` | text | Header text. |
| `id` | id | Block ID. Must be unique in the file. Default: s<slide>-<type><n>. |

Body: optional — Text typed into the prompt without Enter.

````mdx
```terminal cwd=services/importer rows=12
python -m importer --help
```
````

### output

Static data in the output viewer: from the body or from a file. YAML files show as a tree or a table.

`` ```output [file=…] [view=…] [title=…] [id=…] ``

| Attribute | Type | Meaning |
|---|---|---|
| `file` | path | Path of a file to show. Without it, the body is the content. |
| `view` | auto, text, json, table, log | First view of the output. Default: auto. |
| `title` | text | Header text. |
| `id` | id | Block ID. Must be unique in the file. Default: s<slide>-<type><n>. |

Body: optional — The content, when there is no file.
- Use either file or a body.

````mdx
```output view=table file=out/report.json
```
````

### Columns

Places 2 to 4 Col children side by side.

`` <Columns [widths=…]>…</Columns> ``

| Attribute | Type | Meaning |
|---|---|---|
| `widths` | ratio | Width ratio, for example "2:1". Default: equal widths. |

Content: required.
Children: only Col (2 to 4).
- Put an empty line after <Col> and before </Col> when the column contains Markdown or blocks.

````mdx
<Columns widths="2:1">
  <Col>

  ```code file=src/app.py symbol=main
  ```

  </Col>
  <Col>

  Text for the right column.

  </Col>
</Columns>
````

### Col

One column of Columns.

`` <Col>…</Col> ``

Content: optional.
Valid only inside: Columns.

````mdx
<Col>

Column content.

</Col>
````

### Tabs

Shows one Tab at a time, with a tab bar. The first tab is active at the start.

`` <Tabs>…</Tabs> ``

Content: required.
Children: only Tab (1 to 12).

````mdx
<Tabs>
  <Tab label="Before">

  ```python
  retry()
  ```

  </Tab>
  <Tab label="After">

  ```python
  retry(backoff=True)
  ```

  </Tab>
</Tabs>
````

### Tab

One tab of Tabs.

`` <Tab label=…>…</Tab> ``

| Attribute | Type | Meaning |
|---|---|---|
| `label` | text | Text on the tab. Required. |

Content: optional.
Valid only inside: Tabs.

````mdx
<Tab label="Before">

Content.

</Tab>
````

### Step

Hides its content until the presenter advances. Steps appear in document order.

`` <Step>…</Step> ``

Content: required.

````mdx
<Step>

- Shown after one "next"

</Step>
````

### Callout

A highlighted box.

`` <Callout [type=…] [title=…]>…</Callout> ``

| Attribute | Type | Meaning |
|---|---|---|
| `type` | info, success, warning, danger | Colour and icon. Default: info. |
| `title` | text | Bold first line. |

Content: optional.

````mdx
<Callout type="warning" title="Breaking change">
The --force flag is gone.
</Callout>
````

### Ref

Inline reference to source code: a chip that opens the code in an overlay.

`` <Ref file=… [line=…] [lines=…] [symbol=…] [label=…] /> ``

| Attribute | Type | Meaning |
|---|---|---|
| `file` | path | Path of the source file, relative to the project root. Required. |
| `line` | number | One line. |
| `lines` | line set | One continuous line range. |
| `symbol` | text | Part by name, as for the code block. |
| `label` | text | Text of the chip. Default: path and line. |

No content.
- Write it as a self-closing tag inside a sentence: <Ref file="a.py" symbol="main" />.

````mdx
The delay is computed in <Ref file="src/importer/retry.py" symbol="RetryPolicy.backoff" />.
````

### Notes

Speaker notes. Only the presenter window shows them.

`` <Notes>…</Notes> ``

Content: optional.

````mdx
<Notes>
Mention ticket IMP-311 here.
</Notes>
````

### image

A picture from a project file, for example a screenshot, in Markdown image syntax.

`` ![alt text](path "title") ``

Markdown syntax: no attributes, no fence.
- The path is relative to the project root, like file= of a code block.
- Types: PNG, JPEG, GIF, SVG, WebP. Over 2 MB gives a warning; over 10 MB is an error.
- An address of another machine (http:, https:, //) is an error: save the picture in the project.
- Alone in its paragraph, the image shows as a block with a header and full screen (f). Inside a sentence, it shows at the height of the text.
- The header shows the title, else the alt text. An image without alt text gives a warning.
- Write the path in the image: a reference-style image (![alt][name]) is an error.
- Give an SVG file width and height attributes, or a viewBox; the block scales the picture to the slide width at most.

````mdx
![The import report after the sync](docs/report.png "Import report")
````

### table

A Markdown table in GitHub style, for comparisons and facts.

`` | Head | Head |, then |:---|---:|, then one line per row ``

Markdown syntax: no attributes, no fence.
- The second line separates the header from the rows: :--- aligns a column left, :---: centres it, ---: aligns it right.
- Cells can hold bold, italic, inline code, links, and inline images. Write | in a cell as \|.
- A table works inside Columns, Tabs, and Step.
- For data that a command prints, use a run block instead: a JSON list of objects shows as a table with search.

````mdx
| Metric | Before | After |
|:---|---:|---:|
| Failed imports per day | 41 | 3 |
| Mean retry delay | 0 s | 1.5 s |
````

### HTML tags

Only these HTML tags are valid: `<br>`, `<kbd>`, `<sub>`, `<sup>`. Any other tag is an error.

<!-- end of elements -->

## Common mistakes

| Mistake | Correct |
|---|---|
| Code copied into a snippet | `code file=… symbol=…` reads it from the file and stays current |
| `lines=40-72` for a function | `symbol=Class.method`: the range follows the code when lines move |
| Text after the opening fence of a `code` block | The body of `code` is empty: the opening and the closing fence on two lines |
| `---` directly below a text line | An empty line before and after `---`; otherwise it makes a heading |
| `List<int>` or `<b>` in text | Inline code `` `List<int>` ``; Markdown `**bold**` |
| `<Columns>` with Markdown directly after the tag | An empty line after `<Col>` and before `</Col>` |
| A `run` that fails on purpose without `expect` | `expect=2` (the expected exit code) |
| A long-running server in a `run` block | Use a command that ends, or a `terminal` block |
| More than 40 lines in one `code` block | One definition with `symbol=`, or a shorter range |

## Template

````mdx
---
title: Sprint 42 — <feature>
---

# <Feature>

Sprint 42 · <team>

- <what changed, in one line>
- <why it matters>

<Notes>
<what to say first>
</Notes>

---

# What changed

```diff range=main..HEAD file=src/app/feature.py
```

---

# How it works

<Columns widths="3:2">
  <Col>

  ```code file=src/app/feature.py symbol=Feature.run
  ```

  </Col>
  <Col>

  ```mermaid
  flowchart TD
    Input --> Feature --> Output
  ```

  </Col>
</Columns>

---

# Live demo

```run id=demo-run
python -m app feature --json
```

---

# Next steps

- <next step>
````
