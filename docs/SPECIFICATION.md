# Codestage — Specification

| | |
|---|---|
| Status | Draft 1 |
| Date | 2026-12-17 |
| Related documents | [Architecture](ARCHITECTURE.md) · [Implementation plan](IMPLEMENTATION_PLAN.md) |

This document says **what** Codestage does. The [architecture](ARCHITECTURE.md) says **how**. The [implementation plan](IMPLEMENTATION_PLAN.md) says **in which order**.

**How to read the IDs.** Each requirement has a stable ID, for example **FMT-1**. The other two documents refer to these IDs. IDs with the prefix `A-` and `D-` are architecture sections and design decisions. IDs with the prefix `P` are plan phases. `R-` IDs are risks. Each ID in this document set is a link.

---

## 1. Purpose

Codestage is a local tool for sprint demo presentations. A developer or an AI coding agent writes one compact text file. Codestage renders that file in the browser as a presentation that shows real source code, diagrams, and live command runs.

The typical subject of a demo is a Python application that runs from the command line. Its source files are mainly Python, YAML, JSON, and Markdown. Codestage gives these four file types full support: syntax highlighting ([EL-SNIP-2]) and lookup by name ([EL-CODE-3]).

Codestage has three goals:

1. **Compact to write.** The demo file is short. An element that shows source code refers to the file; it does not copy the code. An agent can write a full demo with few tokens.
2. **Live.** Code, diffs, and command output come from the real project at presentation time.
3. **Safe to present.** A rehearse step finds errors before the demo. Recorded output replaces a live run that fails. Secrets are masked.

## 2. Users and main flow

| Role | Who | What they do |
|---|---|---|
| Author | An AI coding agent, or a developer | Writes the demo file |
| Presenter | A developer | Rehearses, then presents from the browser on a shared screen |
| Audience | The scrum team and stakeholders | Watch the shared screen |

Main flow:

1. The author writes `demos/sprint-42.mdx` in the project repository.
2. The author runs `codestage check` until the file has no errors.
3. The presenter runs `codestage rehearse`. Codestage runs each command and records the output.
4. The presenter runs `codestage demos/sprint-42.mdx`. The browser opens.
5. The presenter goes through the slides, runs commands live, and answers questions with the editable commands and the terminal.

## 3. Scope

**Version 1** contains all requirements in sections 5 to 14.

**Later** items are in [section 15](#15-later). They are not part of version 1.

**Non-goals:**

- Codestage is not a general slide designer. It has no free positioning, no animations, and no image editing.
- Codestage is not a hosted service. It runs on the presenter's machine and serves only that machine.
- Codestage is not a notebook. Each command run is a new process. Run blocks do not share state.
- Windows is not a supported platform in version 1.

## 4. Glossary

| Term | Meaning |
|---|---|
| Demo file | The `.mdx` file that describes one demo |
| Slide | One screen of the demo. Slides are separated by `---` |
| Element | A unit of content with special rendering. An element is a block or a component |
| Block | An element written as a fenced code block, for example `run` |
| Component | An element written as a tag, for example `<Columns>` |
| Project root | The folder that file paths in the demo file refer to |
| Run | One execution of a command from a `run` block |
| Recording | The saved result of a run |
| Rehearse | The command that runs all commands of a demo and records the results |
| Diagnostic | One error or warning about the demo file, with a line number |
| Present mode | The state when the server shows the demo in the browser |

---

## 5. Demo file format

Design: [A-6], [D-4]. Plan: [P1].

### 5.1 File

- <a id="fmt-1"></a>**FMT-1** A demo is one UTF-8 text file with the extension `.mdx`.
- <a id="fmt-2"></a>**FMT-2** The text is Markdown (CommonMark) with the GitHub extensions: tables, task lists, strikethrough, and bare URL links.

### 5.2 Front matter

- <a id="fmt-3"></a>**FMT-3** The file can start with a YAML front matter block. All fields are optional. An unknown field is an error.

| Field | Type | Default | Meaning |
|---|---|---|---|
| `title` | text | First heading of the first slide | Title of the demo |
| `root` | path | Nearest parent folder that contains `.git`. If there is none, the folder of the demo file | Project root. Relative to the demo file |
| `cwd` | path | `.` | Default working directory for commands. Relative to the project root |
| `venv` | path | none | Python virtual environment folder. Relative to the project root. Commands run with this environment active ([RUN-3]) |
| `env` | map | empty | Environment variables for commands |
| `envFile` | path | none | A dotenv file with environment variables. Relative to the project root |
| `shell` | text | `bash` | Shell that executes `run` commands |
| `timeout` | seconds | `120` | Default time limit for one run |
| `setup` | list of commands | empty | Commands that prepare state before a rehearsal ([REH-8]) |
| `mask` | list of regular expressions | empty | Extra patterns for secret masking ([SEC-7]) |
| `theme` | `auto`, `light`, `dark` | `auto` | Initial colour theme |

### 5.3 Slides

- <a id="fmt-4"></a>**FMT-4** A line with `---` at the top level of the file separates two slides. The line must have an empty line before it and after it. A `---` inside a component does not separate slides.
- <a id="fmt-5"></a>**FMT-5** The first heading of a slide is the slide title. A slide without a heading has the title "Slide N".

### 5.4 Blocks

- <a id="fmt-6"></a>**FMT-6** A block is a fenced code block whose first word is a reserved type: `code`, `diff`, `mermaid`, `run`, `terminal`, `output`. Attributes follow the type on the same line. An attribute is `name=value`, `name="value with spaces"`, or a bare `name` (a flag that is true). An unknown attribute is an error.
- <a id="fmt-7"></a>**FMT-7** A fenced code block with any other first word is a snippet ([EL-SNIP-1]). Standard Markdown code blocks therefore work without change. An unknown attribute of a snippet gives a warning, not an error, and Codestage ignores it.
- Line sets, used by `lines` and `highlight`, are written as `12`, `40-72`, or `1-3,7,10-12`.

### 5.5 Components

- <a id="fmt-8"></a>**FMT-8** A component is written as a tag with the syntax of JSX, for example `<Callout type="warning">`. Only the components of [section 6.8](#68-components) are valid. The HTML tags `br`, `kbd`, `sub`, and `sup` are also valid. Any other tag is an error. An attribute value is quoted text, or a literal in braces: a number, `true`, `false`, or quoted text. Example: `line={51}`.
- <a id="fmt-9"></a>**FMT-9** The file contains no executable code. Codestage does not support `import`, `export`, or JavaScript expressions in the text. Braces in normal text are plain characters: the sentence `returns {"ok": true}` needs no escape.

A `<` in normal text that is directly followed by a letter or digit starts a tag. Text such as `List<int>` or `x<3` must be in inline code. `a < b` with spaces is plain text.

### 5.6 Paths and IDs

- <a id="fmt-10"></a>**FMT-10** Each `file` attribute is a path relative to the project root. The path must stay inside the project root. A `cwd` value is relative to the project root and can point outside it.
- <a id="fmt-11"></a>**FMT-11** Each block has an ID. The `id` attribute sets it. An explicit ID must be unique in the file. Without the attribute, Codestage makes the ID from the slide number, the block type, and a counter, for example `s3-run1`.

---

## 6. Elements

Design: [A-5], [A-6], [A-15]. Plan: [P1], [P2], [P4], [P5].

| Element | Kind | Purpose | Section |
|---|---|---|---|
| snippet | block | Code written in the demo file | [6.1](#61-snippet) |
| `code` | block | Code read from a project file | [6.2](#62-code) |
| `diff` | block | Changes from git | [6.3](#63-diff) |
| `mermaid` | block | Diagram | [6.4](#64-mermaid) |
| `run` | block | Command run, fixed or editable | [6.5](#65-run) |
| `terminal` | block | Interactive shell | [6.6](#66-terminal) |
| `output` | block | Static data in the output viewer | [6.7](#67-output) |
| `Columns`, `Tabs`, `Step`, `Callout`, `Ref`, `Notes` | component | Layout, reveal, references, speaker notes | [6.8](#68-components) |
| image | Markdown | Picture from a project file, for example a screenshot | [6.9](#69-images) |
| table | Markdown | GitHub table ([FMT-2]) | [5.1](#51-file) |

### 6.1 Snippet

````markdown
```python title="Retry with backoff" highlight=2-3
for attempt in range(max_tries):
    delay = base * 2 ** attempt
    time.sleep(delay)
```
````

| Attribute | Meaning |
|---|---|
| `title` | Header text |
| `highlight` | Line set to emphasise. Line 1 is the first line of the snippet |
| `numbers` | Flag. Show line numbers |

- <a id="el-snip-1"></a>**EL-SNIP-1** Codestage shows the body with syntax highlighting for the named language. An unknown language is shown as plain text and gives a warning.
- <a id="el-snip-2"></a>**EL-SNIP-2** Highlighting for Python, YAML, JSON, Markdown, shell, and diff is ready when the server starts. Codestage loads each other language on first use. This applies to snippets and to `code` blocks.

### 6.2 `code`

````markdown
```code file=src/importer/retry.py symbol=RetryPolicy.backoff mark="2 **"
```

```code file=deploy/compose.yaml symbol=services.importer.environment
```

```code file=README.md symbol="Usage"
```
````

| Attribute | Meaning |
|---|---|
| `file` | Required. Path of the source file |
| `lines` | Line set to show. Must be one continuous range |
| `symbol` | Name of the part to show: a Python definition, a YAML or JSON key, or a Markdown heading ([EL-CODE-3]) |
| `highlight` | Line set to emphasise. The numbers are line numbers of the file |
| `mark` | Text. Codestage emphasises each shown line that contains this text |
| `lang` | Language for highlighting. The default comes from the file extension |
| `title` | Header text. The default is the path and the line range |

- <a id="el-code-1"></a>**EL-CODE-1** Codestage reads the code from the file at the time of rendering. The body of the block must be empty.
- <a id="el-code-2"></a>**EL-CODE-2** With `lines`, Codestage shows that range. Without `lines` and without `symbol`, Codestage shows the full file. A range outside the file is an error. `lines` together with `symbol` is an error.
- <a id="el-code-3"></a>**EL-CODE-3** With `symbol`, Codestage finds the named part of the file and shows it. The reference stays correct when line numbers in the file change. The file type sets the meaning of the name: Python ([EL-CODE-7]), YAML and JSON ([EL-CODE-8]), Markdown ([EL-CODE-9]). `symbol` with another file type is an error. A symbol that does not exist is an error; the diagnostic lists the names that exist in the file.
- <a id="el-code-4"></a>**EL-CODE-4** Codestage shows the real line numbers of the file. The header shows the path, the line range, and the symbol name.
- <a id="el-code-5"></a>**EL-CODE-5** `highlight` and `mark` emphasise lines. All other shown lines are dimmed when at least one line is emphasised.
- <a id="el-code-6"></a>**EL-CODE-6** A `code` block that shows more than 40 lines gives a warning, because it does not fit on a slide.
- <a id="el-code-7"></a>**EL-CODE-7** **Python:** the symbol is a function, a class, or a method. Nested names use a dot: `RetryPolicy.backoff`. Codestage shows the definition from its first decorator to the last line of its body.
- <a id="el-code-8"></a>**EL-CODE-8** **YAML and JSON:** the symbol is a key path with dots: `services.importer.environment`. A number selects a list item, counted from 0: `steps.1`. Codestage shows the key and its full value. A key that contains a dot cannot be part of a path; use the parent key, or `lines`.
- <a id="el-code-9"></a>**EL-CODE-9** **Markdown:** the symbol is the text of a heading: `symbol="Usage"`. Upper case and lower case are equal. Codestage shows the heading and its section, to the line before the next heading of the same or a higher level. When two headings have the same text, Codestage uses the first one and gives a warning.

### 6.3 `diff`

````markdown
```diff range=main..HEAD file=src/importer/retry.py view=split
```
````

| Attribute | Meaning |
|---|---|
| `range` | Git revision range. Codestage passes it to `git diff`. Examples: `main..HEAD`, `main...HEAD`, `HEAD~1` |
| `file` | Path, or paths separated by commas. Limits the diff to these files |
| `view` | `unified` (default) or `split` |
| `context` | Number of unchanged lines around each change. Default `3` |

- <a id="el-diff-1"></a>**EL-DIFF-1** With `range` and an empty body, Codestage reads the diff from the git repository of the project root. The diff contains only the files inside the project root, and its paths are relative to the root, as all other paths of the demo file are.
- <a id="el-diff-2"></a>**EL-DIFF-2** With a body and no `range`, the body is a literal unified diff. Codestage shows it with the same viewer.
- <a id="el-diff-3"></a>**EL-DIFF-3** The viewer shows added and deleted lines in colour, with line numbers of both versions and syntax highlighting. It supports a unified view and a split view.
- <a id="el-diff-4"></a>**EL-DIFF-4** A diff with more than one file shows a file list with the count of added and deleted lines. Each file can collapse. An invalid range, or a range with no changes, is an error in `check`.

### 6.4 `mermaid`

````markdown
```mermaid title="Import flow"
flowchart LR
  CLI --> Importer --> Queue
```
````

- <a id="el-mmd-1"></a>**EL-MMD-1** Codestage renders the body as a Mermaid diagram. The diagram follows the colour theme.
- <a id="el-mmd-2"></a>**EL-MMD-2** `codestage check` reports Mermaid syntax errors with the line number in the demo file.
- <a id="el-mmd-3"></a>**EL-MMD-3** If a diagram fails to render in the browser, the block shows the error message and the source. The other parts of the slide stay intact.

### 6.5 `run`

````markdown
```run editable cwd=services/importer expect=0
python -m importer sync --dry-run --json
```
````

| Attribute | Meaning |
|---|---|
| `editable` | Flag. The presenter can change the command on the page |
| `cwd` | Working directory. Default: front matter `cwd` |
| `timeout` | Time limit in seconds. Default: front matter `timeout` |
| `expect` | Expected exit code. Default `0`. Use another value when the demo shows a failure on purpose |
| `view` | Force a view of the output: `auto` (default), `text`, `json`, `table`, `log` |
| `title` | Header text |
| `id` | Block ID ([FMT-11]) |

- <a id="el-run-1"></a>**EL-RUN-1** The block shows the command with shell syntax highlighting, and a Run button. The body can have more than one line; the shell executes the full body as one script.
- <a id="el-run-2"></a>**EL-RUN-2** **Fixed mode** (default): the presenter cannot change the command.
- <a id="el-run-3"></a>**EL-RUN-3** **Editable mode** (`editable`): the command is in an input field. The presenter can change it and run it. A Reset control restores the original command. `Ctrl+Enter` in the field starts the run.
- <a id="el-run-4"></a>**EL-RUN-4** During and after a run, the block shows the status and the output as [section 7](#7-command-execution) and [section 8](#8-output-viewer) specify.
- <a id="el-run-5"></a>**EL-RUN-5** A run that ends with an exit code other than `expect` is a failed run. The block shows it as failed and offers the recording ([REH-5]).

### 6.6 `terminal`

````markdown
```terminal cwd=services/importer rows=16
python -m importer shell
```
````

| Attribute | Meaning |
|---|---|
| `cwd` | Working directory. Default: front matter `cwd` |
| `shell` | Shell program. Default: the login shell of the user (`$SHELL`) |
| `rows` | Height in text rows. Default `16` |
| `title` | Header text |
| `id` | Block ID ([FMT-11]) |

- <a id="el-term-1"></a>**EL-TERM-1** The block is a full interactive shell in the page. It supports colours, cursor control, and programs that ask for input or draw progress bars.
- <a id="el-term-2"></a>**EL-TERM-2** The shell starts when the slide is shown for the first time. Codestage types the body into the prompt but does not press Enter. The presenter presses Enter.
- <a id="el-term-3"></a>**EL-TERM-3** The shell session stays alive when the presenter goes to other slides. A Restart control ends the session and starts a new one.
- <a id="el-term-4"></a>**EL-TERM-4** The terminal follows the size of its block and the font scale of the page.
- <a id="el-term-5"></a>**EL-TERM-5** If the terminal library is not available on the machine, the block shows the message "Terminal is not available on this machine" and the body as a snippet. All other elements work ([NFR-10]).

### 6.7 `output`

````markdown
```output view=table file=out/report.json
```
````

| Attribute | Meaning |
|---|---|
| `file` | Path of a file to show. Without it, the body is the content |
| `view` | As for `run` |
| `title` | Header text |

- <a id="el-out-1"></a>**EL-OUT-1** The block shows static content in the output viewer of [section 8](#8-output-viewer). Use it for data that a command cannot produce live.
- <a id="el-out-2"></a>**EL-OUT-2** With `file`, Codestage reads the file at the time of rendering and reloads it when the file changes.
- <a id="el-out-3"></a>**EL-OUT-3** A YAML file (`.yaml`, `.yml`) shows in the tree view or the table view, in the same way as JSON.

### 6.8 Components

````mdx
<Columns widths="2:1">
  <Col>

  ```code file=src/importer/retry.py symbol=RetryPolicy
  ```

  </Col>
  <Col>

  <Callout type="info" title="Why">
  The old code retried without a delay.
  </Callout>

  </Col>
</Columns>

The delay is computed in <Ref file="src/importer/retry.py" symbol="RetryPolicy.backoff" />.

<Notes>
Mention ticket IMP-311 here.
</Notes>
````

- <a id="el-col-1"></a>**EL-COL-1** `<Columns>` places its `<Col>` children side by side. It accepts 2 to 4 columns. `widths="2:1"` sets the width ratio; the default is equal widths.
- <a id="el-tabs-1"></a>**EL-TABS-1** `<Tabs>` shows one of its `<Tab label="...">` children at a time, with a tab bar. The first tab is active at the start.
- <a id="el-step-1"></a>**EL-STEP-1** `<Step>` hides its content until the presenter advances. Steps of a slide appear in document order ([UI-4]).
- <a id="el-call-1"></a>**EL-CALL-1** `<Callout type="..." title="...">` shows a highlighted box. `type` is `info` (default), `success`, `warning`, or `danger`.
- <a id="el-ref-1"></a>**EL-REF-1** `<Ref file="..." />` is an inline reference to source code. It accepts `line`, `lines`, or `symbol`, and an optional `label`. It shows as a chip with the path and the line. `check` verifies the target in the same way as for a `code` block.
- <a id="el-ref-2"></a>**EL-REF-2** A click on a `Ref` opens an overlay with the referenced code. The overlay has a control to open the file in the editor ([UI-15]).
- <a id="el-notes-1"></a>**EL-NOTES-1** `<Notes>` holds speaker notes. The slide does not show them. The presenter window shows them ([UI-7]).

### 6.9 Images

````markdown
![The import report after the sync](docs/report.png "Import report")

Click the <kbd>Sync</kbd> button ![](docs/icons/sync.svg) to start.
````

- <a id="el-img-1"></a>**EL-IMG-1** The Markdown image syntax shows a picture from a project file: `![alt text]`, then the path and an optional title in parentheses, `(path "title")`. The path is relative to the project root, in the same way as `file` ([FMT-10]). Valid types are PNG, JPEG, GIF, SVG, and WebP, by the file extension. `check` reports an error for a missing file, for a path outside the root, and for another type. A reference-style image (`![alt][name]`) is an error: write the path in the image.
- <a id="el-img-2"></a>**EL-IMG-2** An image address of another machine (`http:`, `https:`, `//`) is an error, because the page loads nothing from the network ([NFR-8]). The hint says: save the picture in the project. A `data:image/…` address is valid.
- <a id="el-img-3"></a>**EL-IMG-3** Codestage reads the image file at the time of rendering and reloads the slide when the file changes ([A-16]). A file over 2 MB gives a warning; a file over 10 MB is an error.
- <a id="el-img-4"></a>**EL-IMG-4** An image that is alone in its paragraph shows as a block: in a frame with a header, as wide as the slide or the column at most, with its aspect ratio. The header shows the title, else the alt text, else the path. The block has full screen with pan and zoom ([UI-8], [UI-9]). An image inside a sentence shows inline, at the height of the text.
- <a id="el-img-5"></a>**EL-IMG-5** An image without alt text gives a warning. The alt text describes the picture for screen readers and is the default header text.

---

## 7. Command execution

Design: [A-10], [A-9]. Plan: [P2].

- <a id="run-1"></a>**RUN-1** Each run starts a new process: the shell from the front matter with the command as its script. The process starts in the working directory of the block.
- <a id="run-2"></a>**RUN-2** The environment of the process is built in this order; a later source overrides an earlier one: the environment of the Codestage process, the Codestage defaults ([RUN-4]), `envFile`, `env`.
- <a id="run-3"></a>**RUN-3** With `venv`, Codestage puts the `bin` folder of the virtual environment first in `PATH` and sets `VIRTUAL_ENV`. `python` in a command is then the interpreter of the virtual environment.
- <a id="run-4"></a>**RUN-4** Output appears in the page while the command runs. Codestage sets `PYTHONUNBUFFERED=1` so that Python does not hold output back, and `FORCE_COLOR=1` so that tools keep their colours.
- <a id="run-5"></a>**RUN-5** Codestage captures standard output and standard error as two separate streams and keeps the order of arrival.
- <a id="run-6"></a>**RUN-6** The block shows the state of the run: running with elapsed time, or ended with exit code and duration.
- <a id="run-7"></a>**RUN-7** A Stop control ends the run. Codestage sends a terminate signal to the process and all its child processes. If they are still alive after 3 seconds, Codestage kills them.
- <a id="run-8"></a>**RUN-8** A run that exceeds its time limit is stopped as in [RUN-7]. Its state is "timed out".
- <a id="run-9"></a>**RUN-9** Codestage keeps at most 5 MB of output for one run. It discards the remainder and shows a "truncated" notice.
- <a id="run-10"></a>**RUN-10** The output and state of a run stay in the page until the page closes. They survive slide navigation and a reload of the demo file.
- <a id="run-11"></a>**RUN-11** Different blocks can run at the same time. One block has at most one active run.
- <a id="run-12"></a>**RUN-12** When the Codestage server stops, it stops all processes that it started.
- <a id="run-13"></a>**RUN-13** In present mode, no command from the demo file starts without an action of the presenter (a click or a key press).

## 8. Output viewer

Design: [A-12], [A-15]. Plan: [P2].

- <a id="out-1"></a>**OUT-1** During a run, the viewer shows the output as text with terminal colours. It scrolls with new output. It stops scrolling when the presenter scrolls up.
- <a id="out-2"></a>**OUT-2** After the run ends, Codestage classifies standard output and selects a view. It removes colour codes before classification.

| Standard output is | View |
|---|---|
| One JSON value that is a list of objects | Table ([OUT-4]) |
| Any other single JSON value | Tree ([OUT-3]) |
| Two or more lines, each a JSON object (JSON Lines) | Log ([OUT-5]) |
| Anything else | Text |

- <a id="out-3"></a>**OUT-3** **Tree view:** nodes collapse and expand. The first two levels are open at the start. Each collapsed node shows its item count. Values have a colour per type. A control copies a value.
- <a id="out-4"></a>**OUT-4** **Table view:** one row per object, one column per key. Nested values show as compact JSON. A click on a column header sorts the table.
- <a id="out-5"></a>**OUT-5** **Log view:** one row per line. Codestage detects the time, level, and message fields by their usual names. A row expands to show all fields. The presenter can filter by text and by level.
- <a id="out-6"></a>**OUT-6** Each view has a control to switch to the other valid views and to the raw text. The `view` attribute sets the first view.
- <a id="out-7"></a>**OUT-7** The text view shows both streams in order of arrival; standard error has a different tint. The tree, table, and log views show standard output only, with a section that expands to show standard error.
- <a id="out-8"></a>**OUT-8** The viewer stays responsive with 5 MB of output. It has a search field that finds text in the output.
- <a id="out-9"></a>**OUT-9** A control copies the full output to the clipboard.

## 9. Rehearse and recordings

Design: [A-13]. Plan: [P3].

- <a id="reh-1"></a>**REH-1** A recording is the saved result of one run: command, working directory, exit code, duration, both output streams, time of the run, and git commit of the project.
- <a id="reh-2"></a>**REH-2** Codestage writes a recording in two cases: during `codestage rehearse`, and after a live run of the unchanged command that ends with the expected exit code.
- <a id="reh-3"></a>**REH-3** Recordings are files in the folder `.codestage/` next to the demo file. A recording belongs to one block and one exact command text. When the command or its working directory changes, the old recording is not used.
- <a id="reh-4"></a>**REH-4** Output is masked ([SEC-7]) before Codestage writes it to a recording.
- <a id="reh-5"></a>**REH-5** When a live run fails and a recording exists, the block shows a banner with one control that shows the recorded output. The presenter can also show the recording before a run.
- <a id="reh-6"></a>**REH-6** Recorded output always has the visible label "Recorded" with the date and time. The audience can see that the output is not live.
- <a id="reh-7"></a>**REH-7** `codestage rehearse` does these steps in order: the checks of `codestage check`; the `setup` commands; each `run` block in file order with its original command. It does not execute `terminal` blocks; it lists them as manual steps.
- <a id="reh-8"></a>**REH-8** The `setup` commands of the front matter run before the first block in a rehearsal. Present mode has a Reset control that runs them again. A setup command that fails stops the rehearsal.
- <a id="reh-9"></a>**REH-9** `rehearse` prints a report with one line per block: ID, slide, result (pass, fail, timed out), exit code, and duration. The exit code of `rehearse` is `0` only when all checks and all runs pass.

## 10. Presentation UI

Design: [A-15], [A-16]. Plan: [P1], [P4], [P5], [P6].

- <a id="ui-1"></a>**UI-1** **Slide view** (default): the page shows one slide. A slide that is taller than the window scrolls.
- <a id="ui-2"></a>**UI-2** **Scroll view:** the page shows all slides as one document, with an outline of slide titles. One control switches between the two views and keeps the position.
- <a id="ui-3"></a>**UI-3** The presenter navigates with the keyboard ([section 10.1](#101-keyboard)) and with on-screen controls.
- <a id="ui-4"></a>**UI-4** "Next" shows the next hidden `Step` of the slide. When all steps are visible, "next" goes to the next slide. "Previous" does the reverse. The scroll view shows all steps.
- <a id="ui-5"></a>**UI-5** The URL contains the slide number and the step. A reload of the page, or a copied URL, opens the same position.
- <a id="ui-6"></a>**UI-6** An overview shows all slides as a grid of titles and small previews. A click opens the slide.
- <a id="ui-7"></a>**UI-7** A presenter window, in a second browser window, shows the speaker notes of the current slide, the title of the next slide, a timer, and the clock. It follows the main window, and its navigation controls move the main window.
- <a id="ui-8"></a>**UI-8** Each block has a control that shows it in full screen, and one that restores it.
- <a id="ui-9"></a>**UI-9** A diagram in full screen supports pan and zoom with the mouse.
- <a id="ui-10"></a>**UI-10** The presenter can scale the font of the full page. Codestage keeps the setting between sessions.
- <a id="ui-11"></a>**UI-11** The page has a light theme and a dark theme. `auto` follows the system setting. One control switches the theme. Code, diagrams, and terminals follow the theme.
- <a id="ui-12"></a>**UI-12** When the demo file or a referenced file changes on disk, the page updates without a manual reload. It keeps the slide, the step, the run outputs, and the terminal sessions.
- <a id="ui-13"></a>**UI-13** When the demo file has an error, the page shows the diagnostics with line numbers in an overlay. The last valid version of the demo stays visible below the overlay.
- <a id="ui-14"></a>**UI-14** Keyboard shortcuts do not act while the focus is in a terminal, an editable command, or a search field. One shortcut for "next" and one for "previous" act in all cases.
- <a id="ui-15"></a>**UI-15** The header of a `code` block, a file in a `diff` block, and the overlay of a `Ref` each have a control that opens the file at the line in the editor. The default editor is VS Code. An option sets another editor ([CLI-3]).
- <a id="ui-16"></a>**UI-16** A help overlay lists all keyboard shortcuts.
- <a id="ui-17"></a>**UI-17** The slide view shows the position as "slide N of M".

### 10.1 Keyboard

| Key | Action |
|---|---|
| `→`, `Space`, `PageDown` | Next step or slide |
| `←`, `PageUp` | Previous step or slide |
| `Home`, `End` | First slide, last slide |
| `Ctrl+Alt+→`, `Ctrl+Alt+←` | Next, previous. Acts in all cases ([UI-14]) |
| `o` | Overview |
| `v` | Switch between slide view and scroll view |
| `p` | Open the presenter window |
| `f` | Full screen for the block under the pointer |
| `r` | Run the first visible `run` block of the slide that has no output yet ([RUN-13]) |
| `t` | Switch theme |
| `+`, `-`, `0` | Font larger, smaller, reset |
| `?` | Help |
| `Esc` | Close an overlay; leave full screen; leave an editable command |

## 11. Command-line interface

Design: [A-4], [A-18]. Plan: [P0], [P1], [P2], [P3], [P4], [P7].

- <a id="cli-1"></a>**CLI-1** `codestage <file>` starts present mode: it starts the server, prints the URL, and opens the browser. `codestage present <file>` is the same command.
- <a id="cli-2"></a>**CLI-2** `--port <n>` sets the port. The default is `4400`. If the port is in use, Codestage uses the next free port and prints it. `--no-open` does not open the browser.
- <a id="cli-3"></a>**CLI-3** `--locked` turns off editable commands and terminals ([SEC-5]). `--editor <name>` sets the editor for "open in editor": `vscode` (default), `cursor`, `idea`, or a URL template with the placeholders `{file}` (absolute path) and `{line}`. Another value is an error.
- <a id="cli-4"></a>**CLI-4** `codestage check <file>` validates the demo file and all its references without running a command. It prints one line per diagnostic: `file:line:column`, severity, message, and a hint for the fix. `--json` prints the diagnostics as JSON. The exit code is `1` when there is at least one error.
- <a id="cli-5"></a>**CLI-5** `codestage rehearse <file>` works as [REH-7] specifies. `--only <id>` runs one block. `--no-setup` skips the setup commands. `--json` prints the report as JSON.
- <a id="cli-6"></a>**CLI-6** `codestage elements` prints the reference of all elements: syntax, attributes, and one example each. `codestage elements <name>` prints one element. `--json` prints the reference as JSON.
- <a id="cli-7"></a>**CLI-7** `codestage init [file]` writes a template demo file with the standard sections of a sprint demo: goal, what changed, architecture, live demo, next steps. It does not overwrite an existing file. It adds the line `.codestage/` to the `.gitignore` file in the folder of the demo file, unless the line is there, so that recordings stay out of git.
- <a id="cli-8"></a>**CLI-8** `codestage skill --install [folder]` copies the agent skill into the project. The default folder is `.claude/skills/codestage`. Without `--install`, the command prints the skill text.
- <a id="cli-9"></a>**CLI-9** `--help` works for the program and for each command. `--version` prints the version and the git commit of the installation.

## 12. Agent support

Design: [A-5], [A-6]. Plan: [P1], [P7].

- <a id="agt-1"></a>**AGT-1** Codestage ships a skill file for AI coding agents. It contains: when to use Codestage; the steps to write a demo (collect the changes, write the file, run `check`, run `rehearse`); the format rules; a short reference of all elements; the common mistakes; and a template.
- <a id="agt-2"></a>**AGT-2** The element reference has one source: the element registry in the code. The `elements` command, the validation, and the reference in the skill all come from it. A test fails when the skill differs from the registry.
- <a id="agt-3"></a>**AGT-3** Each diagnostic has a rule name, a position (line and column), a message, and a hint that says how to correct the file. An agent can correct the file from the diagnostics alone.
- <a id="agt-4"></a>**AGT-4** An agent that has only the skill and the project can write a valid demo. Acceptance test: a new agent session writes a demo of the sample project; `check` passes after at most two correction rounds.
- <a id="agt-5"></a>**AGT-5** In present mode, the server serves a complete guide for AI agents at `/llms.txt`, in Markdown, after the convention of llmstxt.org. `/llms-full.txt` serves the same text. The guide holds everything that an agent needs to write a demo with no other source: the steps, the format rules, the reference of all elements (from the registry, [AGT-2]), the front matter, the command line, the keys of the presentation, the output viewer, the limits, the common mistakes, a template, and a complete example. The guide contains no data of the current project. `present` prints its address next to the address of the page.

## 13. Security

Design: [A-17], [A-14], [D-11]. Plan: [P0], [P1], [P2], [P5].

**Trust model.** A demo file can run commands. Treat it like a shell script: open only demo files from a source that you trust. The requirements below protect the presenter from other programs and web pages, not from the demo file.

- <a id="sec-1"></a>**SEC-1** The server accepts connections only on the loopback address `127.0.0.1`.
- <a id="sec-2"></a>**SEC-2** The server creates a random session token at start. The URL that it prints contains the token. The browser exchanges it for a cookie. Each request and each WebSocket connection without the valid cookie is refused. The only exception is the agent guide (`/llms.txt`, `/llms-full.txt`, [AGT-5]): it is static documentation with no project data, so an agent can fetch it without the cookie. The Host check of [SEC-3] still applies to it.
- <a id="sec-3"></a>**SEC-3** The server refuses a request whose `Host` header is not its own address, and a WebSocket connection whose `Origin` header is not its own origin.
- <a id="sec-4"></a>**SEC-4** For a fixed run, the browser sends only the block ID. The server takes the command from its own copy of the demo file.
- <a id="sec-5"></a>**SEC-5** With `--locked`, the server refuses editable runs and terminal sessions, and the page does not show these controls.
- <a id="sec-6"></a>**SEC-6** The server reads only the files that the demo file refers to, and only inside the project root. The browser cannot request an arbitrary path.
- <a id="sec-7"></a>**SEC-7** Codestage masks secrets in run output before the output goes to the browser or to a recording. It masks: values of variables from `envFile` and `env` whose names look like secrets (for example `TOKEN`, `SECRET`, `PASSWORD`, `KEY`); common token formats; and matches of the front matter `mask` patterns. In a `terminal` block, masking is best effort only; the specification does not guarantee it there.

## 14. Quality requirements

Design: [A-3], [A-18], [A-19]. Plan: [P0], [P1], [P2], [P5], [P6], [P7].

- <a id="nfr-1"></a>**NFR-1** Codestage runs as one process and uses one port for the page, the API, and the WebSocket.
- <a id="nfr-2"></a>**NFR-2** After installation, one command starts Codestage: `codestage <file>`. It needs no configuration file.
- <a id="nfr-3"></a>**NFR-3** Codestage runs on Node.js 22.12 or later. The build tools need this version.
- <a id="nfr-4"></a>**NFR-4** Supported platforms: macOS on Apple Silicon and Intel (the primary target), and Linux.
- <a id="nfr-5"></a>**NFR-5** Installation on macOS needs no administrator rights and no compiler. The terminal library is the only part with native code.
- <a id="nfr-6"></a>**NFR-6** For a demo of 30 slides, the first slide is visible within 2 seconds after the server starts.
- <a id="nfr-7"></a>**NFR-7** Output of a run appears in the page within 100 ms after the process writes it.
- <a id="nfr-8"></a>**NFR-8** In present mode, Codestage makes no network request to another machine. All fonts, scripts, and styles come from the local server.
- <a id="nfr-9"></a>**NFR-9** The page works in the current versions of Chrome, Edge, Safari, and Firefox.
- <a id="nfr-10"></a>**NFR-10** If the terminal library fails to install or load, all features except the `terminal` block work.
- <a id="nfr-11"></a>**NFR-11** An error in the demo file never gives an empty page. An error in one block does not break the other blocks.
- <a id="nfr-12"></a>**NFR-12** Codestage is installed from its git repository with three commands: `git clone`, `npm install`, `npm link`. `npm install` also builds the application. An update is `git pull` and `npm install`.

## 15. Later

These items are outside version 1. Design notes: [A-20]. Backlog: [P-LATER].

| ID | Item |
|---|---|
| <a id="lat-1"></a>**LAT-1** | Chart block: a chart from inline data or from command output |
| <a id="lat-2"></a>**LAT-2** | Test result view: run pytest and show a pass and fail summary |
| <a id="lat-3"></a>**LAT-3** | Compare runs: two commands side by side, or a diff of two outputs |
| <a id="lat-4"></a>**LAT-4** | File tree block with marks for new and changed files |
| <a id="lat-5"></a>**LAT-5** | Code walkthrough: step through one snippet with a moving highlight and captions |
| <a id="lat-6"></a>**LAT-6** | Export: one static HTML file with the recorded outputs |
| <a id="lat-7"></a>**LAT-7** | Screenshot command, so that an agent can see the rendered slide |
| <a id="lat-8"></a>**LAT-8** | Demo index: open a folder and select one of its demos |
| <a id="lat-9"></a>**LAT-9** | Custom components from the project |
| <a id="lat-10"></a>**LAT-10** | `symbol` lookup for TypeScript, JavaScript, and other languages |
| <a id="lat-11"></a>**LAT-11** | Run options: pseudo-terminal mode for progress bars, standard input, and detection of JSON after log lines |
| <a id="lat-12"></a>**LAT-12** | Replay of a recording with the original timing |
| <a id="lat-13"></a>**LAT-13** | Ticket references, HTTP request block, parameter forms for commands |
| <a id="lat-14"></a>**LAT-14** | Windows support |
| <a id="lat-15"></a>**LAT-15** | Rendered view of a Markdown file: show a section as formatted text, not as source |
| <a id="lat-16"></a>**LAT-16** | Distribution through an npm registry, so that `npx codestage` works with no clone |

## 16. Complete example

`````mdx
---
title: Sprint 42 — Importer retries
venv: .venv
envFile: .env
setup:
  - python -m importer reset --fixtures
---

# Importer retries

Sprint 42 · Team Data

- The importer now retries failed requests with a delay.
- A new `--dry-run` flag shows the plan without writes.

<Notes>
Start with the incident of 3 December.
</Notes>

---

# What changed

```diff range=main..HEAD file=src/importer/retry.py view=split
```

---

# How it works

<Columns widths="3:2">
  <Col>

  ```code file=src/importer/retry.py symbol=RetryPolicy.backoff mark="2 **"
  ```

  </Col>
  <Col>

  ```mermaid
  flowchart TD
    Call --> Ok{Success?}
    Ok -- yes --> Done
    Ok -- no --> Wait[Wait base × 2ⁿ] --> Call
  ```

  </Col>
</Columns>

<Step>

The policy is used in <Ref file="src/importer/client.py" symbol="Client.fetch" />.

</Step>

---

# Configuration

```code file=config/importer.yaml symbol=retry
```

---

# Live: dry run

```run editable
python -m importer sync --dry-run --json
```

---

# Live: failure on purpose

```run expect=2
python -m importer sync --source missing.csv
```

---

# Questions

```terminal
python -m importer --help
```
`````

<!-- link definitions: generated, do not edit below this line -->

[A-3]: ARCHITECTURE.md#a-3
[A-4]: ARCHITECTURE.md#a-4
[A-5]: ARCHITECTURE.md#a-5
[A-6]: ARCHITECTURE.md#a-6
[A-9]: ARCHITECTURE.md#a-9
[A-10]: ARCHITECTURE.md#a-10
[A-12]: ARCHITECTURE.md#a-12
[A-13]: ARCHITECTURE.md#a-13
[A-14]: ARCHITECTURE.md#a-14
[A-15]: ARCHITECTURE.md#a-15
[A-16]: ARCHITECTURE.md#a-16
[A-17]: ARCHITECTURE.md#a-17
[A-18]: ARCHITECTURE.md#a-18
[A-19]: ARCHITECTURE.md#a-19
[A-20]: ARCHITECTURE.md#a-20
[AGT-2]: #agt-2
[AGT-5]: #agt-5
[CLI-3]: #cli-3
[D-4]: ARCHITECTURE.md#d-4
[D-11]: ARCHITECTURE.md#d-11
[EL-CODE-3]: #el-code-3
[EL-CODE-7]: #el-code-7
[EL-CODE-8]: #el-code-8
[EL-CODE-9]: #el-code-9
[EL-SNIP-1]: #el-snip-1
[EL-SNIP-2]: #el-snip-2
[FMT-2]: #fmt-2
[FMT-10]: #fmt-10
[FMT-11]: #fmt-11
[NFR-8]: #nfr-8
[NFR-10]: #nfr-10
[OUT-3]: #out-3
[OUT-4]: #out-4
[OUT-5]: #out-5
[P-LATER]: IMPLEMENTATION_PLAN.md#p-later
[P0]: IMPLEMENTATION_PLAN.md#p0
[P1]: IMPLEMENTATION_PLAN.md#p1
[P2]: IMPLEMENTATION_PLAN.md#p2
[P3]: IMPLEMENTATION_PLAN.md#p3
[P4]: IMPLEMENTATION_PLAN.md#p4
[P5]: IMPLEMENTATION_PLAN.md#p5
[P6]: IMPLEMENTATION_PLAN.md#p6
[P7]: IMPLEMENTATION_PLAN.md#p7
[REH-5]: #reh-5
[REH-7]: #reh-7
[REH-8]: #reh-8
[RUN-3]: #run-3
[RUN-4]: #run-4
[RUN-7]: #run-7
[RUN-13]: #run-13
[SEC-3]: #sec-3
[SEC-5]: #sec-5
[SEC-7]: #sec-7
[UI-4]: #ui-4
[UI-7]: #ui-7
[UI-8]: #ui-8
[UI-9]: #ui-9
[UI-14]: #ui-14
[UI-15]: #ui-15
