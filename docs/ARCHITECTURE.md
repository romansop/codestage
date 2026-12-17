# Codestage — Architecture

| | |
|---|---|
| Status | Draft 1 |
| Date | 2026-12-17 |
| Related documents | [Specification](SPECIFICATION.md) · [Implementation plan](IMPLEMENTATION_PLAN.md) |

This document says **how** Codestage is built. The [specification](SPECIFICATION.md) says what it does. The [implementation plan](IMPLEMENTATION_PLAN.md) says in which order.

Section IDs (`A-1` …), decision IDs (`D-1` …), and risk IDs (`R-1` …) are stable. The other documents link to them.

---

<a id="a-1"></a>
## A-1 Overview

Codestage is one Node.js process. It has three jobs:

1. It converts the demo file into a document model (JSON).
2. It serves a browser application that renders the document model.
3. It runs commands and terminal sessions for the browser application.

```mermaid
flowchart LR
  subgraph Machine[Presenter's machine]
    subgraph Server[Codestage process, one port]
      CLI[CLI]
      Pipeline[Document pipeline]
      HTTP[HTTP API and static files]
      WS[WebSocket]
      Runner[Command runner]
      Term[Terminal sessions]
      Store[Recording store]
    end
    Browser[Browser application]
    Files[(Demo file and project files)]
    Git[(git)]
    Procs[Child processes]
  end
  CLI --> Pipeline
  Files --> Pipeline
  Git --> Pipeline
  Pipeline --> HTTP
  HTTP --> Browser
  Browser <--> WS
  WS --> Runner --> Procs
  WS --> Term --> Procs
  Runner --> Store
```

The same pipeline serves the three commands `present`, `check`, and `rehearse`. `check` runs the pipeline and prints the diagnostics. `rehearse` runs the pipeline and the command runner without a browser.

---

<a id="a-2"></a>
## A-2 Design decisions

| ID | Decision | Reason |
|---|---|---|
| <a id="d-1"></a>**D-1** | One Node.js process serves the page, the API, and the WebSocket on one port | [NFR-1], [NFR-2]. One command to start; nothing to configure |
| <a id="d-2"></a>**D-2** | Fastify is the server. The frontend is a React application that Vite builds to static files during installation | The build runs once, inside `npm install`. At run time the server only serves files. Next.js gives no benefit here: its routes do not support WebSockets, and demo files live outside the application |
| <a id="d-3"></a>**D-3** | The server resolves all content. The browser receives a complete document model and only renders it | The same pipeline serves `check` and `rehearse` without a browser ([CLI-4], [CLI-5]). The browser never reads files ([SEC-6]) |
| <a id="d-4"></a>**D-4** | The demo file is parsed as Markdown plus JSX tags. It is never compiled to JavaScript and never executed | [FMT-9]. Braces in text are safe. Each error has a line number. There is no code injection path through the file format |
| <a id="d-5"></a>**D-5** | One element registry defines each element: its attributes, description, and example | [AGT-2]. Validation, the `elements` command, and the skill cannot drift apart |
| <a id="d-6"></a>**D-6** | A `run` uses pipes, not a pseudo-terminal | [RUN-5]. Standard output stays separate from standard error, so JSON detection is reliable ([OUT-2]) |
| <a id="d-7"></a>**D-7** | A `terminal` uses `node-pty`. It is an optional dependency, and it is loaded only when the first terminal opens | [NFR-5], [NFR-10]. A machine where the library does not load loses only the terminal block |
| <a id="d-8"></a>**D-8** | Syntax highlighting runs on the server (Shiki). Diagrams render in the browser (Mermaid) | Highlighted code arrives ready to show; the browser bundle stays small. Mermaid needs a browser to draw |
| <a id="d-9"></a>**D-9** | Symbol lookup uses one parser per file type, each without native code: tree-sitter compiled to WebAssembly for Python, the `yaml` library for YAML and JSON, and the Markdown parser of the pipeline for Markdown | [EL-CODE-3]. Each parser gives exact line positions. Two of the three are dependencies in any case. Python lookup does not depend on the installed Python version. Other programming languages need only another tree-sitter grammar file ([LAT-10]) |
| <a id="d-10"></a>**D-10** | Recordings are JSON files next to the demo file | [REH-3]. Easy to inspect, to delete, and to ignore in git |
| <a id="d-11"></a>**D-11** | The server binds to loopback only, and it requires a session cookie and a matching origin | [SEC-1], [SEC-2], [SEC-3]. A local server that runs shell commands must refuse other web pages |
| <a id="d-12"></a>**D-12** | Codestage is one npm package with a `bin` entry. It is installed from a git clone. The `prepare` script builds it during `npm install` | [NFR-12]. No registry account and no publish step. A later move to an npm registry needs no code change ([LAT-16]) |

---

<a id="a-3"></a>
## A-3 Technology stack

Versions are the current releases on 2026-12-17. [P0] pins them in `package.json`. Where [P0] chose another version or library, the table says why.

| Area | Library | Version | Use |
|---|---|---|---|
| Runtime | Node.js | ≥ 22.12 | [NFR-3]. Vite 8 needs 22.12 |
| Language | TypeScript | 6.0 | All code. Not 7.0: `typescript-eslint` 8 accepts TypeScript below 6.1 only ([R-6]) |
| Server | fastify | 5.12 | HTTP server |
| | @fastify/static | 11.0 | Serves the built frontend |
| | ws | 8.23 | WebSocket endpoint. The server routes the upgrade itself, so that Vite can share the port in development ([R-3]). The session cookie needs no library |
| | @fastify/middie | 9.4 | Hosts the Vite middleware in development only |
| CLI | commander | 15.1 | Command parsing |
| | open | 11.0 | Opens the browser |
| Parsing | unified, remark-parse | 11.0 | Markdown parser |
| | remark-gfm | 4.0 | GitHub Markdown extensions ([FMT-2]) |
| | remark-frontmatter, yaml | 5.0, 2.9 | Front matter ([FMT-3]); key lookup in YAML and JSON files ([EL-CODE-8]) |
| | micromark-extension-mdx-jsx, mdast-util-mdx-jsx | 3.0, 3.2 | JSX tags ([FMT-8]) |
| | micromark-extension-mdx-md | 2.0 | Turns off raw HTML and indented code |
| | remark-rehype | 11.1 | Markdown tree to HTML tree |
| | zod | 4.6 | Attribute schemas in the registry |
| Code | shiki | 4.6 | Syntax highlighting |
| | web-tree-sitter, tree-sitter-python | 0.27, 0.25 | Symbol lookup in Python files ([EL-CODE-7]) |
| | parse-diff | 0.14 | Parses `git diff` output |
| Execution | node-pty (optional) | 1.1 | Pseudo-terminal for `terminal` |
| | dotenv | 18.0 | Reads `envFile` |
| | chokidar | 6.0 | File watching |
| Frontend | react | 19.3 | UI |
| | vite, @vitejs/plugin-react | 8.4, 6.3 | Build and development server |
| | hast-util-to-jsx-runtime | 2.3 | HTML tree to React elements |
| | mermaid | 13.0 | Diagrams |
| | @xterm/xterm, @xterm/addon-fit | 6.0, 0.11 | Terminal in the page |
| | anser | 2.4 | Terminal colour codes to HTML |
| | @tanstack/react-virtual | 3.15 | Long output lists |
| Tests | vitest | 5.1 | Unit and integration tests |
| | @playwright/test | 1.66 | Browser tests |
| Build | tsup, tsx | 8.5, 4.23 | Server build; development runner. Not tsup 9: it needs Node.js 22.18 or 24.11 |

External programs: `git` (for `diff` blocks) and the shell of the user.

---

<a id="a-4"></a>
## A-4 Source layout

```text
codestage/
├─ docs/                    Specification, architecture, plan
├─ src/
│  ├─ cli/                  Command definitions: present, check, rehearse, elements, init, skill
│  ├─ shared/               Code used by server and browser
│  │  ├─ model.ts           Document model types (A-7)
│  │  ├─ protocol.ts        WebSocket message types (A-9)
│  │  ├─ registry/          Element registry (A-5)
│  │  └─ classify.ts        Output classification (A-12)
│  ├─ server/
│  │  ├─ pipeline/          parse, validate, slides, resolve, serialize (A-6)
│  │  ├─ resolvers/         One file per block type: code, diff, snippet, output …
│  │  ├─ symbols/           Symbol lookup: Python, YAML and JSON, Markdown
│  │  ├─ http/              Fastify app, routes, auth (A-8, A-17)
│  │  ├─ ws/                WebSocket handler (A-9)
│  │  ├─ runner/            Command runner, environment, masking (A-10, A-14)
│  │  ├─ terminal/          Terminal sessions (A-11)
│  │  ├─ recordings/        Recording store, rehearse (A-13)
│  │  └─ watch/             File watching (A-16)
│  └─ client/
│     ├─ app/               Shell, routing, keyboard, store
│     ├─ render/            Document renderer
│     ├─ blocks/            One folder per block type
│     ├─ components/        Columns, Tabs, Step, Callout, Ref, Notes
│     ├─ output/            Text, tree, table, and log views
│     ├─ presenter/         Presenter window
│     └─ styles/            Themes
├─ skill/                   SKILL.md for agents
├─ templates/               Template for `codestage init`
├─ examples/
│  ├─ sample-app/           Small Python command-line app with YAML, JSON, and Markdown files
│  └─ demo.mdx              Demo that uses each element
└─ tests/
   ├─ fixtures/             Demo files, valid and invalid
   └─ e2e/                  Playwright tests
```

Rule: `src/shared` imports nothing from `server` or `client`. `server` and `client` do not import each other.

---

<a id="a-5"></a>
## A-5 Element registry

The registry is the single definition of each element ([D-5]).

```ts
interface ElementDef<A> {
  name: string;                    // "run", "Columns"
  kind: 'block' | 'component';
  summary: string;                 // one line, for the reference
  attributes: z.ZodObject<A>;      // schema; each field has a description
  body: 'none' | 'optional' | 'required';
  children?: string[];             // valid child components, e.g. Columns → ["Col"]
  inline?: boolean;                // true for Ref
  example: string;                 // demo file text
}
```

Users of the registry:

| User | Use |
|---|---|
| Validator ([A-6]) | Checks names, attributes, body, and children |
| `codestage elements` ([CLI-6]) | Prints the reference as text or JSON |
| Skill build ([AGT-2]) | Writes the reference section of `skill/SKILL.md`; a test compares them |
| Browser renderer ([A-15]) | Maps each name to a React component; a test verifies that each registry entry has one |

---

<a id="a-6"></a>
## A-6 Document pipeline

```mermaid
flowchart TD
  Src[Demo file text] --> Parse[1 Parse]
  Parse --> Val[2 Validate]
  Val --> Split[3 Split into slides]
  Split --> Res[4 Resolve blocks]
  Res --> Ser[5 Serialize]
  Ser --> Doc[DemoDocument JSON]
  Reg[Element registry] --> Val
  FS[(Project files)] --> Res
  G[(git)] --> Res
  Val -. diagnostics .-> Doc
  Res -. diagnostics .-> Doc
```

**1 Parse.** `unified` with `remark-parse`, `remark-frontmatter`, `remark-gfm`, and a small plugin that adds two syntax extensions: `micromark-extension-mdx-md` and `micromark-extension-mdx-jsx`. The expression and import extensions of MDX are **not** loaded. This gives the behaviour of [FMT-8] and [FMT-9]: tags are parsed, braces in text stay text. The result is a Markdown tree (mdast). A syntax error stops the pipeline with one diagnostic that has a line and a column.

**2 Validate.** The validator walks the tree and creates diagnostics ([AGT-3]). Rules:

| Rule | Checks |
|---|---|
| `frontmatter` | Fields and types of the front matter ([FMT-3]) |
| `unknown-element` | Tag names against the registry and the allowed HTML tags ([FMT-8]) |
| `attributes` | Attribute names and values against the schema ([FMT-6]) |
| `attribute-literal` | An attribute in braces is a literal ([FMT-8]) |
| `children` | For example: `Columns` contains only `Col`, 2 to 4 times ([EL-COL-1]) |
| `body` | For example: a `code` block has an empty body ([EL-CODE-1]) |
| `duplicate-id` | Explicit IDs are unique ([FMT-11]) |
| `slide-break` | A heading whose source ends with a `---` line: a slide break without an empty line before it ([FMT-4]) |
| `esm-text` | Warning: a paragraph that starts with `import` or `export` ([FMT-9]) |
| `image-remote`, `image-reference`, `image-alt` | An image address of another machine; a reference-style image; a warning for an image without alt text ([EL-IMG-1], [EL-IMG-2], [EL-IMG-5]) |

The parser adds the rule `syntax`. The resolvers of step 4 add these rules: `file` (path outside the root, missing, or not readable), `range` (lines outside the file), `symbol-not-found`, `symbol-file-type`, `symbol-duplicate` (warning), `too-long` (warning), `highlight-range` (warning), `mark-not-found` (warning), `unknown-language` (warning), `mermaid-syntax`, `cwd`, `diff-git`, `diff-body`, `output-file`. Each diagnostic has a hint ([AGT-3]); a fixture test verifies it.

**3 Split.** The splitter cuts the tree at each top-level thematic break. For each slide it finds the title ([FMT-5]), numbers the `Step` components, moves `Notes` content into a separate tree, and gives each block its ID ([FMT-11]).

**4 Resolve.** One resolver per block type turns the block into data. Resolvers run in parallel.

| Block | Resolver work | Diagnostics |
|---|---|---|
| snippet | Highlight with Shiki | Unknown language ([EL-SNIP-1]) |
| `code` | Check the path ([FMT-10]); read the file; find the range by `lines` or `symbol`; highlight; compute emphasised lines | File not found; range outside file; symbol not found; more than 40 lines ([EL-CODE-2], [EL-CODE-3], [EL-CODE-6]) |
| `diff` | Check that the root is in a repository; run `git diff --no-ext-diff --no-textconv --relative -U<context> --end-of-options <range> -- <files>` with an argument list, never through a shell; parse; highlight the old side and the new side of each hunk as one text each | Not a git repository; invalid range; no changes ([EL-DIFF-4]); a body that is not a unified diff |
| `mermaid` | Pass the source. Parse it with `mermaid.parse` for diagnostics only | Syntax error ([EL-MMD-2]) |
| `run` | Compute working directory, time limit, and recording key; look up the recording | Working directory not found |
| `terminal` | Compute working directory and shell | Working directory not found |
| `output` | Read the file, or take the body. Convert a YAML file to JSON text ([EL-OUT-3]) | File not found; invalid YAML |
| `Ref` | As `code`, for the referenced range | As `code` ([EL-REF-1]) |
| image | Check the path ([FMT-10]) and the type; read the file; encode it as a `data:` URL; add the file to the watch list ([EL-IMG-3]) | `file`, `image-type`, `image-size` ([EL-IMG-1], [EL-IMG-3]) |

Highlighting: Shiki loads the grammars for Python, YAML, JSON, Markdown, shell, and diff when the server starts. It loads each other grammar on first use ([EL-SNIP-2]).

Symbol lookup ([EL-CODE-3], [D-9]): the file extension selects one of three lookup functions. Each returns a start line and an end line, or the list of names that exist.

| File type | Parser | Method |
|---|---|---|
| Python (`.py`) | tree-sitter | Walk the path of names (`RetryPolicy` → `backoff`) through `class_definition` and `function_definition` nodes. A `decorated_definition` node gives the start line, so decorators are included ([EL-CODE-7]) |
| YAML and JSON (`.yaml`, `.yml`, `.json`) | `yaml` library, `parseDocument` with a line counter | Walk the key path through maps and lists. The range is from the key to the end of its value ([EL-CODE-8]). JSON files use the same parser, because YAML syntax contains JSON syntax |
| Markdown (`.md`) | The Markdown parser of step 1 | Find the heading by its text. The range ends before the next heading of the same or a higher level ([EL-CODE-9]) |

When the name is not found, the resolver puts the closest existing names in the hint.

**5 Serialize.** Markdown content becomes an HTML tree (hast) with `mdast-util-to-hast`. Each block becomes a placeholder node `<cs-block id="…">`; each `Ref` becomes `<cs-ref id="…">`. An image that is alone in its paragraph replaces the paragraph with `<cs-block id="…">`; an image inside a sentence becomes `<cs-image id="…">` ([EL-IMG-4]). The image data is a `data:` URL in the block map, so no HTTP route serves project files ([D-3], [SEC-6]). Each component becomes a node `<cs-columns>`, `<cs-tab>`, and so on, with literal properties. An unknown tag becomes `<cs-invalid>`. The block data goes into a separate map. The result is the `DemoDocument` of [A-7].

A fatal error in step 1 gives a document with diagnostics and no slides. Errors in steps 2 and 4 are local: the block becomes an error block that shows its diagnostic, and all other blocks render ([NFR-11]).

---

<a id="a-7"></a>
## A-7 Document model

```ts
interface DemoDocument {
  version: 1;
  revision: number;                 // increases with each reload
  file: string;                     // absolute path of the demo file
  root: string;                     // absolute project root
  meta: { title: string; theme: 'auto' | 'light' | 'dark' };
  capabilities: { terminal: boolean; editable: boolean; setup: boolean; terminalReason?: string };
  slides: Slide[];
  blocks: Record<string, Block>;    // by block ID
  diagnostics: Diagnostic[];
  stale: boolean;                   // slides of the last valid version during a fatal error (A-16)
}

interface Slide {
  index: number;
  title: string;
  steps: number;                    // count of Step components
  content: HastRoot;                // contains cs-block, cs-ref, and cs-* nodes
  notes: HastRoot | null;
}

// Highlighted code is a list of lines of tokens, not an HTML tree: smaller, and the browser needs no parser.
interface Token { c: string; l?: string; d?: string; f?: number }   // text, light colour, dark colour, font style
interface CodeLine { n: number; tokens: Token[]; emphasis?: boolean } // n: line number that the viewer shows

type Block =                        // each type also has `line`: its line in the demo file
  | { type: 'snippet'; id; title?; lang; lines: CodeLine[]; numbers: boolean }
  | { type: 'code'; id; title; file; symbol?; startLine; endLine; lang; lines: CodeLine[]; editorUrl }
  | { type: 'ref'; id; label; file; symbol?; startLine; endLine; lang; lines: CodeLine[]; editorUrl }
  | { type: 'diff'; id; title?; view: 'unified' | 'split'; range?; files: DiffFile[] }
  | { type: 'mermaid'; id; title?; source }
  | { type: 'run'; id; title?; command; commandLines: CodeLine[]; editable; cwd; timeoutSec;
      expect; view: OutputView; recordingKey; recording: RecordingInfo | null }
  | { type: 'terminal'; id; title?; cwd; shell; rows; prefill; prefillLines: CodeLine[] }
  | { type: 'output'; id; title?; view: OutputView; text; file? }
  | { type: 'image'; id; file; alt; title?; src; bytes }     // src: a data: URL (EL-IMG-3)
  | { type: 'error'; id; original; source; diagnostics: Diagnostic[] };

interface Diagnostic {
  severity: 'error' | 'warning';
  rule: string;                     // e.g. "symbol-not-found"
  message: string;
  hint?: string;                    // how to correct the file
  line: number; column: number;     // position in the demo file
  blockId?: string;
}

type OutputView = 'auto' | 'text' | 'json' | 'table' | 'log';
interface RecordingInfo { key: string; recordedAt: string; exitCode: number; durationMs: number }
```

`src/shared/model.ts` is the exact form of these types.

`capabilities.terminal` is false when `node-pty` does not load or when the server runs with `--locked`. `capabilities.editable` is false with `--locked` ([SEC-5]).

---

<a id="a-8"></a>
## A-8 HTTP API

All routes except the token exchange and the agent guide require the session cookie ([A-17]).

| Method and path | Purpose |
|---|---|
| `GET /?t=<token>` | Token exchange: sets the cookie and redirects to `/` |
| `GET /`, `GET /assets/*` | The browser application (static files) |
| `GET /api/document` | The current `DemoDocument` ([A-7]) |
| `GET /api/recordings/:key` | One recording ([A-13]) |
| `GET /api/health` | Server version and state. Used by tests |
| `GET /llms.txt`, `GET /llms-full.txt` | The agent guide ([AGT-5]), `text/markdown`. No cookie needed. `src/shared/llms.ts` builds it once at start from the skill file (with the element reference of the registry), the shared shortcut table, and `examples/demo.mdx`. It contains no project data |
| `GET /ws` | WebSocket upgrade ([A-9]) |

The API has no route that takes a file path ([SEC-6]).

---

<a id="a-9"></a>
## A-9 WebSocket protocol

One WebSocket connection per browser window carries all live traffic. Each message is a JSON object with a `type` field. The message types are TypeScript types in `src/shared/protocol.ts`; server and browser compile against the same file.

**Browser to server**

| Type | Fields | Meaning |
|---|---|---|
| `run.start` | `runId`, `blockId`, `command?` | Start a run. `command` is accepted only for an editable block ([SEC-4]) |
| `run.stop` | `runId` | Stop a run ([RUN-7]) |
| `term.open` | `termId`, `blockId`, `cols`, `rows` | Start a terminal session |
| `term.input` | `termId`, `data` | Keys typed |
| `term.resize` | `termId`, `cols`, `rows` | New size ([EL-TERM-4]) |
| `term.close` | `termId` | End the session |
| `setup.start` | — | Run the setup commands ([REH-8]) |

**Server to browser**

| Type | Fields | Meaning |
|---|---|---|
| `hello` | `protocol`, `capabilities` | First message after connect |
| `doc.changed` | `revision` | The document changed; fetch it again ([A-16]) |
| `run.started` | `runId`, `startedAt` | The process is running |
| `run.output` | `runId`, `stream`, `seq`, `data` | Output chunk. `stream` is `stdout` or `stderr` ([RUN-5]) |
| `run.exit` | `runId`, `exitCode`, `signal`, `durationMs`, `timedOut`, `truncated`, `recorded` | The run ended |
| `run.error` | `runId`, `message` | The process did not start, the block is unknown, or the block has an active run already ([RUN-11]) |
| `term.ready` | `termId` | The shell is running |
| `term.data` | `termId`, `data` | Terminal output |
| `term.exit` | `termId`, `exitCode` | The shell ended |
| `setup.output`, `setup.exit` | as for `run`; `setup.output` adds `command`, `setup.exit` adds `ok` and `error` | Progress of the setup commands |
| `error` | `code`, `message` | A refused message, for example in locked mode |

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  participant P as Process
  B->>S: run.start (runId, blockId)
  S->>S: Look up the command by blockId
  S->>P: spawn shell -c command
  S-->>B: run.started
  loop While the process writes
    P-->>S: stdout or stderr chunk
    S->>S: Mask secrets
    S-->>B: run.output
  end
  P-->>S: exit
  S->>S: Save recording if the run passed
  S-->>B: run.exit
```

When the connection closes, the server stops the runs and terminal sessions of that connection. The browser reconnects with a growing delay.

---

<a id="a-10"></a>
## A-10 Command runner

The runner is one module. The WebSocket handler, the `rehearse` command, and the setup commands all use it.

- **Start ([RUN-1]).** `spawn(shell, ['-c', command], { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })`. `detached` puts the process in its own process group.
- **Environment ([RUN-2], [RUN-3], [RUN-4]).** One function builds the environment: process environment; then `PYTHONUNBUFFERED=1` and `FORCE_COLOR=1`; then `envFile`; then `env`; then the `venv` changes to `PATH` and `VIRTUAL_ENV`.
- **Output ([RUN-5], [NFR-7]).** Each stream goes through a UTF-8 decoder that keeps incomplete characters, then through the masker ([A-14]), then to the listener with a sequence number.
- **Stop and time limit ([RUN-7], [RUN-8]).** The runner sends `SIGTERM` to the process group (`kill(-pid)`). After 3 seconds it sends `SIGKILL`.
- **Size limit ([RUN-9]).** After 5 MB the runner drops further output and sets `truncated`. The process continues.
- **Shutdown ([RUN-12]).** A registry holds all live process groups. Handlers for `SIGINT`, `SIGTERM`, and process exit stop them. The server stops them, and closes the WebSockets, in the Fastify `preClose` hook: the HTTP server waits for open WebSockets before `onClose` runs.
- **End of a run.** When the shell exits, the runner sends `SIGTERM` to the rest of its process group, so that no background process outlives the run. It waits at most 300 ms for the pipes to close.
- **Fixed and editable ([SEC-4], [EL-RUN-3]).** The handler takes the command from the document for a fixed block. It accepts a command from the browser only when the block is editable and the server is not locked.

---

<a id="a-11"></a>
## A-11 Terminal sessions

- **Loading ([D-7]).** The module calls `import('node-pty')` inside a `try` block, once, at server start. The result sets `capabilities.terminal`. The environment variable `CODESTAGE_NO_PTY=1` skips the load; the tests use it to check the fallback of [EL-TERM-5], and a user can use it when the terminal misbehaves. On Linux, `node-pty` has no prebuilt binary: `npm install` builds it from source with `node-gyp`, which needs a C++ compiler, `make`, and Python.
- **macOS fix.** The npm package of `node-pty` 1.1.0 ships its helper program `spawn-helper` without the execute permission. Before the first use on macOS, the module sets the permission on `prebuilds/darwin-*/spawn-helper`. This needs no administrator rights ([NFR-5]).
- **Session.** `pty.spawn(shell, [], { name: 'xterm-256color', cols, rows, cwd, env })`. The environment is the same as for a run, without `FORCE_COLOR`, with `TERM=xterm-256color`. The server limits `cols` to 2–500 and `rows` to 2–200. The server writes the prefill text without a line end ([EL-TERM-2]); line ends inside the prefill become spaces, so that nothing runs before the presenter presses Enter. It writes the prefill when the prompt is there: after the first output of the shell and 100 ms of quiet, at the latest 1.5 s after the start. Input of the presenter that comes earlier goes after the prefill, so the two never mix. (A fixed delay of 150 ms failed on a slow macOS runner: the prefill landed in the middle of typed text.) A refused `term.open` gives the `error` message with the code `refused` (locked), `no-terminal`, `unknown-block`, or `term-start`.
- **Lifetime ([EL-TERM-3]).** A session belongs to one WebSocket connection. It ends on `term.close`, when the shell exits, or when the connection closes.
- **Browser side.** One xterm.js instance per session. The instance stays alive when its slide is not visible: its DOM node moves to a hidden holder and back. The terminal does not take `Ctrl+Alt+←` and `Ctrl+Alt+→`, so they navigate also from inside it ([UI-14]). A theme or font scale change applies to open terminals at once.
- **Masking.** The masker of [A-14] works on full lines. A terminal stream has cursor control codes and partial lines, so masking is best effort there ([SEC-7]).

---

<a id="a-12"></a>
## A-12 Output classification

`classify(stdout: string): 'json' | 'table' | 'log' | 'text'` is a pure function in `src/shared`. The browser calls it when a run ends, and for `output` blocks.

1. Remove terminal colour codes. Trim white space.
2. If the text is empty: `text`.
3. If `JSON.parse` of the full text succeeds: `table` when the value is a list with at least one item and each item is an object; otherwise `json`.
4. Split into lines that are not empty. If there are at least two lines and each line parses as a JSON object: `log`.
5. Otherwise: `text`.

The log view finds the display fields by name: time (`timestamp`, `time`, `ts`, `@timestamp`), level (`level`, `levelname`, `severity`), message (`message`, `msg`, `event`).

The classification of a 5 MB text runs in a Web Worker, so that the page stays responsive ([OUT-8]).

---

<a id="a-13"></a>
## A-13 Recordings and rehearse

**Location ([REH-3]).** `<folder of the demo file>/.codestage/<demo file name>/<key>.json`.

**Key.** `<block ID or "auto">-<first 12 hex digits of SHA-256(command + NUL + cwd)>`. A changed command gives another key, so an old recording is never shown for a new command.

**File content ([REH-1]).**

```ts
interface Recording {
  version: 1;
  key: string; blockId: string;
  command: string; cwd: string;
  exitCode: number; durationMs: number;
  recordedAt: string;               // ISO 8601
  gitCommit: string | null;
  source: 'rehearse' | 'live';
  chunks: { t: number; s: 'o' | 'e'; d: string }[];  // ms since start, stream, masked data
}
```

The store writes to a temporary file and renames it, so a reader never sees half a file. When the store creates the folder `.codestage/`, it writes a file `.codestage/.gitignore` with the pattern `*`. Git then ignores the recordings in every project, also when the demo was not made with `codestage init` ([R-7]).

**Writers ([REH-2]).** `rehearse` writes each run that passes. The WebSocket handler writes a live run when the command is unchanged and the exit code is the expected one.

**Rehearse ([REH-7], [REH-9]).** The `rehearse` command: runs the pipeline; stops if there are errors; runs the setup commands with the runner; runs each `run` block in order with the runner; writes recordings; deletes recording files whose key matches no current block; prints the report. A run passes when it ends by itself with the expected exit code: a stopped or timed-out run never passes. With `--only`, rehearse deletes no recordings. For a failed run, the report shows the last 12 lines of its output.

**Setup in present mode ([REH-8]).** The Reset control sends `setup.start`. The server runs the setup commands in the working directory of the front matter, with the same environment and masking as a run. The commands come from the demo file, as fixed commands do, so `--locked` does not turn Reset off.

---

<a id="a-14"></a>
## A-14 Secret masking

The masker is a stream transform between the runner and its listeners ([SEC-7]).

- **Patterns.** Exact values: each value from `envFile` and `env` whose variable name matches `TOKEN|SECRET|PASSWORD|PASSWD|PWD|KEY|CREDENTIAL` and whose length is at least 6. Formats: a built-in list (for example AWS access keys, GitHub tokens, JSON Web Tokens, `Bearer` headers). Custom: the `mask` patterns of the front matter.
- **Line buffer.** A secret can be split across two chunks. The masker holds an incomplete last line until the line end arrives, or until 100 ms pass with no new data.
- **Replacement.** Each match becomes `••••••`.

Masking happens before the data leaves the runner. The browser and the recording files receive only masked data ([REH-4]).

---

<a id="a-15"></a>
## A-15 Browser application

- **Rendering ([D-3]).** `hast-util-to-jsx-runtime` converts the slide tree to React elements. A component map connects `cs-block` to a `BlockHost` that selects the React component by block type, and each `cs-*` node to its layout component.
- **State.** One store holds: the document; the navigation state (slide, step, view); the run states by block ID; the terminal sessions by block ID; the settings (theme, font scale). Run states and sessions are outside the slide components, so they survive navigation and reload ([RUN-10], [UI-12]).
- **Routing ([UI-5]).** The URL hash holds the position: `#/3/1` is slide 3, step 1. `#/presenter` is the presenter window.
- **Presenter window ([UI-7]).** Both windows have the same origin. They exchange the navigation state through a `BroadcastChannel` named `codestage-<port>`. No server traffic is needed. The main window owns the position: it posts `pos` after each change; the presenter window posts `goto` and, when it opens, `hello`, which the main window answers with `pos`. The presenter window renders the notes and titles only, never a block, so it starts no run and no shell.
- **Views ([UI-2], [UI-6]).** The slide view renders one slide; the scroll view renders all slides with all steps and an outline; the slide at the top of the scroll view is the position. The overview renders each slide small, in the mode `preview`: code shows its first lines, and diagrams, runs, terminals, diffs, and outputs show a one-line stand-in, so the overview loads no diagram and starts nothing.
- **Shortcuts ([UI-16]).** One table in `src/client/app/shortcuts.ts` lists the keys of section 10.1 of the specification. The help overlay shows this table.
- **Lazy parts.** Mermaid and xterm.js load on first use. A demo without diagrams and terminals does not load them ([NFR-6]).
- **Error isolation ([NFR-11]).** Each block renders inside a React error boundary.
- **Themes ([UI-11]).** CSS custom properties define both themes. Shiki emits both colour sets; a CSS rule selects one. Mermaid and xterm.js receive the theme values and re-render when the theme changes.
- **No external resources ([NFR-8]).** The build contains all scripts and styles. The page uses system fonts.

---

<a id="a-16"></a>
## A-16 Live reload

`chokidar` watches: the demo file; each file that a `code`, `output`, or `Ref` element refers to; the `envFile`; and, when the demo has a `diff` block with `range`, the files `HEAD` and `logs/HEAD` of the git folder. Git appends to `logs/HEAD` at each commit, checkout, and reset, so a new commit on the current branch also gives a reload. The resolver asks git for the folder (`git rev-parse --absolute-git-dir`), so a project root in a subfolder of the repository works.

On a change, the server waits 100 ms for further changes, runs the pipeline again, increases `revision`, and sends `doc.changed`. The browser fetches the document and replaces it. Blocks keep their state by block ID ([UI-12]).

If the new version has a fatal parse error, the server keeps the slides of the last valid version and adds the new diagnostics. The browser shows the overlay ([UI-13]).

---

<a id="a-17"></a>
## A-17 Security design

| Threat | Protection | Requirement |
|---|---|---|
| Another machine on the network connects | The server listens on `127.0.0.1` only | [SEC-1] |
| Another local user or program connects | Random token of 128 bits; cookie with `HttpOnly` and `SameSite=Strict`; all routes and the WebSocket check it | [SEC-2] |
| A web page in the same browser connects to the local WebSocket | The WebSocket handler compares the `Origin` header with its own origin. The cookie is `SameSite=Strict` | [SEC-3] |
| DNS rebinding: a foreign host name that resolves to `127.0.0.1` | The server compares the `Host` header with `127.0.0.1:<port>` and `localhost:<port>` | [SEC-3] |
| The browser asks for a command other than the one in the file | Fixed runs go by block ID | [SEC-4] |
| The presenter wants no free command input | `--locked` | [SEC-5] |
| Path traversal | Resolvers reject paths outside the project root. No route takes a path | [SEC-6] |
| Option injection into `git` | `git` runs with an argument list. A `range` that starts with `-` is an error | [EL-DIFF-1] |
| Secrets on the shared screen | Masker | [SEC-7] |

The token exchange: the CLI prints and opens `http://127.0.0.1:4400/?t=<token>`. The server compares the token in constant time, sets the cookie, and redirects to `/`. The token then no longer shows in the address bar.

Outside the scope: a hostile demo file. A demo file can run any command by design.

---

<a id="a-18"></a>
## A-18 Build, packaging, and development

- **Build.** `vite build` writes the browser application to `dist/client`. `tsup` writes the server and the CLI to `dist/`. The dependencies stay external; npm installs them.
- **Installation ([D-12], [NFR-12]).** `git clone`, `npm install`, `npm link`. The `prepare` script of `package.json` runs the build during `npm install`. `npm link` puts the `codestage` command on the `PATH`. If the npm folder for global commands needs administrator rights, a shell alias for `node <clone>/dist/cli.js` does the same job ([NFR-5]).
- **Update.** `git pull`, then `npm install`. The script `npm run update` does both. It first resets `package-lock.json`: npm 10 and npm 11 write this file differently, so `npm install` with another npm version changes it, and `git pull` then refuses a commit that changes it. For the same reason, the build ignores `package-lock.json` when it marks a build as `-dirty` ([CLI-9]).
- **Version ([CLI-9]).** The build writes the git commit into `dist`. `--version` prints the version of `package.json` and that commit.
- **Package fields.** `bin`: `codestage` → `dist/cli.js`. `engines.node`: `>=22`. `node-pty` is in `optionalDependencies`, so a failed install of it does not fail the install of Codestage ([NFR-10]).
- **Platforms ([NFR-4], [NFR-5]).** macOS: `node-pty` installs its ready-made binary; no compiler. Linux: `node-pty` compiles from source; it needs a C++ compiler and Python. The build tools install their own ready-made binaries on both platforms; see [R-9].
- **Development.** `npm run dev` starts the server with `tsx`. The server creates a Vite server in middleware mode and mounts it with `@fastify/middie`. Requests to `/api/` go past Vite. The server handles the WebSocket upgrade for `/ws` and leaves other upgrades to the hot reload socket of Vite. Page, API, WebSocket, and hot reload use one port. See [R-3].

---

<a id="a-19"></a>
## A-19 Test strategy

| Level | Tool | Subjects |
|---|---|---|
| Unit | Vitest | Attribute parser, line sets, validator rules, slide splitter, symbol lookup, classifier, masker, environment builder, recording keys |
| Fixtures | Vitest | Each file in `tests/fixtures/valid` gives a document that matches a stored snapshot. Each file in `tests/fixtures/invalid` gives the expected diagnostics |
| Integration | Vitest | Server routes with `fastify.inject`; authentication; the runner with the sample app (output order, stop, time limit, size limit); `check` and `rehearse` as child processes |
| Browser | Playwright | Present the example demo: navigation, steps, run and stop, output views, recording fallback, terminal, reload on file change, presenter window |
| Consistency | Vitest | Registry against skill ([AGT-2]); registry against renderer map |
| Installation | Script | Clone the repository into an empty folder, run `npm install`, then run `codestage --version` and `codestage check` on the example |

`examples/sample-app` is a small Python command-line program. It has commands that print JSON, print JSON Lines, write to both streams, run slowly, fail with a set exit code, and ask for input. It also has a YAML configuration file, a JSON file, and a README, for the `symbol` tests.

---

<a id="a-20"></a>
## A-20 Risks and open points

| ID | Risk | Effect | Handling |
|---|---|---|---|
| <a id="r-1"></a>**R-1** | The security software of the company Mac blocks the `node-pty` binary, because its signature names no publisher | No `terminal` block on that Mac | The terminal is optional ([D-7]). A one-minute test on the Mac settles it; see [P5] |
| <a id="r-2"></a>**R-2** | Authors write `<` before a letter in normal text, for example `List<int>` | Parse error | The diagnostic has the line and a hint to use inline code. The skill has a rule for it ([AGT-1]) |
| <a id="r-3"></a>**R-3** | In development, the hot reload WebSocket of Vite and the WebSocket of Codestage conflict on one HTTP server | Development setup only | **Settled in [P0]:** the server routes upgrades by path; both sockets work on one port. A browser test verifies it |
| <a id="r-4"></a>**R-4** | Masking misses a secret in a format that no pattern covers | A secret shows on the shared screen | Rehearse shows the real output before the demo. The `mask` field adds patterns. The documentation states the limit |
| <a id="r-5"></a>**R-5** | A very large diff or output makes the page slow | Slow slide | Size limits ([RUN-9]); virtual lists; a diff with many files starts collapsed |
| <a id="r-6"></a>**R-6** | The toolchain has new major versions (TypeScript 7, Vite 8) that some tools may not yet support | Build problems | **Settled in [P0]:** TypeScript 7 does not work with `typescript-eslint`, so TypeScript is pinned to 6.0. Vite 8 works |
| <a id="r-7"></a>**R-7** | A recording contains data that must not go to git | Data leak through a commit | The store writes `.codestage/.gitignore` with `*` ([A-13]). `codestage init` adds `.codestage/` to `.gitignore`. Masking runs before the write ([REH-4]) |
| <a id="r-8"></a>**R-8** | `npm install` in the clone downloads the dependencies from an npm registry. The company network can block the public registry | Installation fails on the Mac | Use the registry mirror of the company. [P0] tests a fresh installation on the Mac early |
| <a id="r-9"></a>**R-9** | The build runs on the Mac during installation. The build tools (Vite, tsup, TypeScript 7) contain native programs with no publisher signature, as `node-pty` does ([R-1]) | Installation fails on the Mac | [P0] tests a fresh installation on the Mac early. Fallback: a `release` branch that contains the built `dist` folder. The Mac then installs only the run-time dependencies, which are JavaScript and WebAssembly, except `node-pty` |

Design notes for later items:

- **Export ([LAT-6]).** The document model is plain JSON ([D-3]). An export embeds it, with the recordings, in one HTML file. Run blocks then show recordings only.
- **Custom components ([LAT-9]).** The registry ([D-5]) is the extension point: a project file adds entries and React components.
- **Other languages ([LAT-10]).** The symbol module takes a grammar and a list of definition node types per language ([D-9]).

---

<a id="a-21"></a>
## A-21 Evidence from experiments

These experiments ran on 2026-12-17 on Linux with Node.js 24.4. They support the decisions above.

| Subject | Result | Supports |
|---|---|---|
| Parser with `micromark-extension-mdx-jsx` and `micromark-extension-mdx-md`, without the MDX expression extension | Braces in text stay text. `a < b` is text. Fenced blocks inside tags parse as code blocks, with or without indentation. An attribute `line={51}` exposes a syntax tree of type `Literal`; `line={foo()}` exposes `CallExpression`, so the validator can reject it. `x<3` and `List<int>` give errors with a line number | [D-4], [R-2] |
| `mermaid.parse()` (version 13.0) in Node.js without a browser | Valid flowchart and sequence diagrams pass. A syntax error gives a message with line and column | [EL-MMD-2], [D-8] |
| `web-tree-sitter` 0.27 with the grammar file from the `tree-sitter-python` package | Finds classes, methods, and functions by dotted name. Includes decorators. Parses `match` statements and generic functions (Python 3.12 syntax) | [D-9] |
| `yaml` 2.9, `parseDocument` with a line counter | Finds a key path and its line range in YAML and in JSON, also in JSON that is indented with tabs. List items work by number. A missing key gives the list of the keys that exist | [EL-CODE-8], [D-9] |
| `remark-parse` on a Markdown file | Finds a heading by its text and the end of its section. A `#` line inside a code block is not taken as a heading | [EL-CODE-9], [D-9] |
| `node-pty` 1.1.0 on Linux | Compiles from source and runs a shell | [D-7] |
| Development mode with Vite 8 middleware in Fastify ([P0]) | The page, the API, the Codestage WebSocket, and the Vite hot reload socket work on one port. Without a path rule, the page fallback of Vite answers `/api/` requests with the HTML page | [D-1], [R-3] |
| TypeScript 7.0 with `typescript-eslint` 8.76 ([P0]) | `typescript-eslint` accepts TypeScript below 6.1 only. TypeScript 6.0.3 works with all tools | [R-6] |
| `node-pty` 1.1.0 package content | Ready-made binaries for macOS (Apple Silicon: signature with no publisher; Intel: no signature) and Windows. None for Linux. `spawn-helper` has no execute permission | [A-11], [R-1] |

<!-- link definitions: generated, do not edit below this line -->

[A-6]: #a-6
[A-7]: #a-7
[A-9]: #a-9
[A-11]: #a-11
[A-13]: #a-13
[A-14]: #a-14
[A-15]: #a-15
[A-16]: #a-16
[A-17]: #a-17
[AGT-1]: SPECIFICATION.md#agt-1
[AGT-2]: SPECIFICATION.md#agt-2
[AGT-3]: SPECIFICATION.md#agt-3
[AGT-5]: SPECIFICATION.md#agt-5
[CLI-4]: SPECIFICATION.md#cli-4
[CLI-5]: SPECIFICATION.md#cli-5
[CLI-6]: SPECIFICATION.md#cli-6
[CLI-9]: SPECIFICATION.md#cli-9
[D-1]: #d-1
[D-3]: #d-3
[D-4]: #d-4
[D-5]: #d-5
[D-7]: #d-7
[D-8]: #d-8
[D-9]: #d-9
[D-12]: #d-12
[EL-CODE-1]: SPECIFICATION.md#el-code-1
[EL-CODE-2]: SPECIFICATION.md#el-code-2
[EL-CODE-3]: SPECIFICATION.md#el-code-3
[EL-CODE-6]: SPECIFICATION.md#el-code-6
[EL-CODE-7]: SPECIFICATION.md#el-code-7
[EL-CODE-8]: SPECIFICATION.md#el-code-8
[EL-CODE-9]: SPECIFICATION.md#el-code-9
[EL-COL-1]: SPECIFICATION.md#el-col-1
[EL-DIFF-1]: SPECIFICATION.md#el-diff-1
[EL-DIFF-4]: SPECIFICATION.md#el-diff-4
[EL-IMG-1]: SPECIFICATION.md#el-img-1
[EL-IMG-2]: SPECIFICATION.md#el-img-2
[EL-IMG-3]: SPECIFICATION.md#el-img-3
[EL-IMG-4]: SPECIFICATION.md#el-img-4
[EL-IMG-5]: SPECIFICATION.md#el-img-5
[EL-MMD-2]: SPECIFICATION.md#el-mmd-2
[EL-OUT-3]: SPECIFICATION.md#el-out-3
[EL-REF-1]: SPECIFICATION.md#el-ref-1
[EL-RUN-3]: SPECIFICATION.md#el-run-3
[EL-SNIP-1]: SPECIFICATION.md#el-snip-1
[EL-SNIP-2]: SPECIFICATION.md#el-snip-2
[EL-TERM-2]: SPECIFICATION.md#el-term-2
[EL-TERM-3]: SPECIFICATION.md#el-term-3
[EL-TERM-4]: SPECIFICATION.md#el-term-4
[EL-TERM-5]: SPECIFICATION.md#el-term-5
[FMT-2]: SPECIFICATION.md#fmt-2
[FMT-3]: SPECIFICATION.md#fmt-3
[FMT-4]: SPECIFICATION.md#fmt-4
[FMT-5]: SPECIFICATION.md#fmt-5
[FMT-6]: SPECIFICATION.md#fmt-6
[FMT-8]: SPECIFICATION.md#fmt-8
[FMT-9]: SPECIFICATION.md#fmt-9
[FMT-10]: SPECIFICATION.md#fmt-10
[FMT-11]: SPECIFICATION.md#fmt-11
[LAT-6]: SPECIFICATION.md#lat-6
[LAT-9]: SPECIFICATION.md#lat-9
[LAT-10]: SPECIFICATION.md#lat-10
[LAT-16]: SPECIFICATION.md#lat-16
[NFR-1]: SPECIFICATION.md#nfr-1
[NFR-2]: SPECIFICATION.md#nfr-2
[NFR-3]: SPECIFICATION.md#nfr-3
[NFR-4]: SPECIFICATION.md#nfr-4
[NFR-5]: SPECIFICATION.md#nfr-5
[NFR-6]: SPECIFICATION.md#nfr-6
[NFR-7]: SPECIFICATION.md#nfr-7
[NFR-8]: SPECIFICATION.md#nfr-8
[NFR-10]: SPECIFICATION.md#nfr-10
[NFR-11]: SPECIFICATION.md#nfr-11
[NFR-12]: SPECIFICATION.md#nfr-12
[OUT-2]: SPECIFICATION.md#out-2
[OUT-8]: SPECIFICATION.md#out-8
[P0]: IMPLEMENTATION_PLAN.md#p0
[P5]: IMPLEMENTATION_PLAN.md#p5
[R-1]: #r-1
[R-2]: #r-2
[R-3]: #r-3
[R-6]: #r-6
[R-7]: #r-7
[R-9]: #r-9
[REH-1]: SPECIFICATION.md#reh-1
[REH-2]: SPECIFICATION.md#reh-2
[REH-3]: SPECIFICATION.md#reh-3
[REH-4]: SPECIFICATION.md#reh-4
[REH-7]: SPECIFICATION.md#reh-7
[REH-8]: SPECIFICATION.md#reh-8
[REH-9]: SPECIFICATION.md#reh-9
[RUN-1]: SPECIFICATION.md#run-1
[RUN-2]: SPECIFICATION.md#run-2
[RUN-3]: SPECIFICATION.md#run-3
[RUN-4]: SPECIFICATION.md#run-4
[RUN-5]: SPECIFICATION.md#run-5
[RUN-7]: SPECIFICATION.md#run-7
[RUN-8]: SPECIFICATION.md#run-8
[RUN-9]: SPECIFICATION.md#run-9
[RUN-10]: SPECIFICATION.md#run-10
[RUN-11]: SPECIFICATION.md#run-11
[RUN-12]: SPECIFICATION.md#run-12
[SEC-1]: SPECIFICATION.md#sec-1
[SEC-2]: SPECIFICATION.md#sec-2
[SEC-3]: SPECIFICATION.md#sec-3
[SEC-4]: SPECIFICATION.md#sec-4
[SEC-5]: SPECIFICATION.md#sec-5
[SEC-6]: SPECIFICATION.md#sec-6
[SEC-7]: SPECIFICATION.md#sec-7
[UI-2]: SPECIFICATION.md#ui-2
[UI-5]: SPECIFICATION.md#ui-5
[UI-6]: SPECIFICATION.md#ui-6
[UI-7]: SPECIFICATION.md#ui-7
[UI-11]: SPECIFICATION.md#ui-11
[UI-12]: SPECIFICATION.md#ui-12
[UI-13]: SPECIFICATION.md#ui-13
[UI-14]: SPECIFICATION.md#ui-14
[UI-16]: SPECIFICATION.md#ui-16
