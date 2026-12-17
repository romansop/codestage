# Codestage — Implementation plan

| | |
|---|---|
| Status | Draft 1 |
| Date | 2026-12-17 |
| Related documents | [Specification](SPECIFICATION.md) · [Architecture](ARCHITECTURE.md) |

This document says **in which order** Codestage is built. The [specification](SPECIFICATION.md) says what it does. The [architecture](ARCHITECTURE.md) says how.

**How to read the tables.** Each task has an ID such as `P2-T3`. The column "Implements" links to the requirements of the specification. The column "Design" links to the architecture. Size: **S** is less than half a day, **M** is about one day, **L** is two to three days, for one developer who writes the code by hand. The estimate of a phase is the sum of its task sizes, at the upper end. The total is about 72 working days. Work with a coding agent is faster; the sizes then show relative effort only.

---

## 1. Phases

| Phase | Name | Result that you can use | Estimate |
|---|---|---|---|
| [P0] | Foundation | One command starts a secured server on one port and shows an empty page | 8 days |
| [P1] | Document pipeline and static elements | A demo with text, code, diagrams, and layout. `check` finds errors. An agent can write static demos | 17 days |
| [P2] | Command runs and output viewer | Live command runs, fixed and editable, with JSON, table, and log views | 12 days |
| [P3] | Rehearse and recordings | `rehearse` verifies a demo. A failed live run falls back to a recording | 6 days |
| [P4] | Symbols, diffs, and references | Code by name in Python, YAML, JSON, and Markdown files; git diffs; clickable references | 8 days |
| [P5] | Interactive terminal | A shell inside a slide | 5 days |
| [P6] | Presenting features | Presenter window, overview, full screen, themes | 8 days |
| [P7] | Agent skill, installation, release | The final skill, `init`, tests in the browser, a verified installation from a git clone | 8 days |
| [P-LATER] | Backlog | Items outside version 1 | — |

```mermaid
flowchart LR
  P0[P0 Foundation] --> P1[P1 Pipeline and static elements]
  P1 --> P2[P2 Runs and output]
  P2 --> P3[P3 Rehearse and recordings]
  P1 --> P4[P4 Symbols, diffs, references]
  P2 --> P5[P5 Terminal]
  P1 --> P6[P6 Presenting features]
  P3 --> P7[P7 Skill, packaging, release]
  P4 --> P7
  P5 --> P7
  P6 --> P7
```

The order P0 → P1 → P2 → P3 is fixed. P4, P5, and P6 are independent of each other; their order can change. The plan lists them by value for a sprint demo. After P3, Codestage is already good enough for a real demo.

The design decisions are in [A-2]. Experiments already confirm four of them: the parser, Mermaid validation without a browser, symbol lookup, and the terminal library on Linux. The results are in [A-21].

## 2. Rules for all phases

A task is done when:

1. The code has unit tests, and all tests pass ([A-19]).
2. `npm run lint` and `npm run typecheck` pass.
3. The example demo `examples/demo.mdx` uses the new feature.
4. A new or changed element is in the registry, and so in `codestage elements` and in the skill ([D-5]).
5. If the behaviour differs from the specification, the specification is changed in the same commit.

A phase is done when all its tasks are done and its exit criteria are true.

---

<a id="p0"></a>
## P0 — Foundation

**Goal:** prove the toolchain and the single-process, single-port design before any feature work.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P0-T1 | Create the repository: `git init`, `package.json` (ES modules, `bin`, `engines`), `.gitignore`, licence | [NFR-3] | [A-18] | S |
| P0-T2 | Set up TypeScript (strict), ESLint, Prettier, Vitest, and the scripts `dev`, `build`, `test`, `lint`, `typecheck`. Verify that the new major versions work together | — | [A-3], [R-6] | M |
| P0-T3 | Create the source layout. Add an import rule that enforces the borders between `shared`, `server`, and `client` | — | [A-4] | S |
| P0-T4 | CLI skeleton with all commands as stubs; `--help` and `--version` | [CLI-1], [CLI-9] | [A-4] | S |
| P0-T5 | Fastify server: listen on `127.0.0.1`, select the port, serve static files, `/api/health`, open the browser | [NFR-1], [SEC-1], [CLI-2] | [D-1], [D-2], [A-8] | M |
| P0-T6 | Session token, cookie exchange, `Host` check, `Origin` check | [SEC-2], [SEC-3] | [A-17], [D-11] | M |
| P0-T7 | Browser application skeleton: Vite, React, base styles, system fonts, no external resources | [NFR-8] | [A-15] | S |
| P0-T8 | WebSocket endpoint with the `hello` message; browser client with reconnect; shared protocol types | — | [A-9] | M |
| P0-T9 | Development mode: Vite middleware inside the Fastify process, hot reload on the same port | — | [A-18], [R-3] | M |
| P0-T10 | Build and installation: `vite build`, `tsup`, the `prepare` script, `--version` with the git commit. Script that clones the repository into an empty folder, runs `npm install`, and runs `codestage --version`. Do the same steps once by hand on the Mac | [NFR-2], [NFR-12] | [D-12], [A-18], [R-8], [R-9] | M |
| P0-T11 | Sample Python app in `examples/sample-app` with the commands that the tests need, and with a YAML file, a JSON file, and a README | — | [A-19] | S |

**Tests:** authentication (no cookie, wrong token, wrong `Host`, wrong `Origin` are all refused); port selection when 4400 is in use; installation script.

**Exit criteria:**
- `node dist/cli.js examples/demo.mdx` starts one process on one port and opens a page that shows "connected".
- A request without the cookie gets status 401. A WebSocket from another origin is refused.
- A fresh clone installs with `npm install` and `npm link` on Linux and on the Mac. `codestage --version` prints the version and the commit.

---

<a id="p1"></a>
## P1 — Document pipeline and static elements

**Goal:** a demo file becomes a rendered presentation with all elements that need no command execution.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P1-T1 | Attribute parser for the first line of a block; line-set parser | [FMT-6] | [A-6] | S |
| P1-T2 | Element registry with schemas, descriptions, and examples for all version 1 elements | [AGT-2] | [A-5], [D-5] | M |
| P1-T3 | Parser: Markdown, GitHub extensions, front matter, JSX tags without expressions | [FMT-1], [FMT-2], [FMT-3], [FMT-8], [FMT-9] | [A-6], [D-4] | M |
| P1-T4 | Validator with all rules of the architecture; diagnostics with position, rule, and hint | [AGT-3] | [A-6], [R-2] | L |
| P1-T5 | Slide splitter: slides, titles, block IDs, step numbers, notes | [FMT-4], [FMT-5], [FMT-11], [EL-STEP-1], [EL-NOTES-1] | [A-6] | M |
| P1-T6 | Snippet resolver with Shiki; both themes; the six standard languages loaded at start | [FMT-7], [EL-SNIP-1], [EL-SNIP-2] | [D-8], [A-6] | M |
| P1-T7 | `code` resolver for `lines`: path check, file read, real line numbers, `highlight`, `mark`, length warning | [EL-CODE-1], [EL-CODE-2], [EL-CODE-4], [EL-CODE-5], [EL-CODE-6], [FMT-10], [SEC-6] | [A-6] | M |
| P1-T8 | `mermaid`: validation in the pipeline; lazy rendering in the browser; error display in the block | [EL-MMD-1], [EL-MMD-2], [EL-MMD-3] | [D-8], [A-15] | M |
| P1-T9 | Serializer to `DemoDocument`; route `/api/document` | — | [A-7], [A-8], [D-3] | M |
| P1-T10 | Browser renderer: tree to React, block host with error boundary, typography, components `Columns`, `Tabs`, `Callout` | [EL-COL-1], [EL-TABS-1], [EL-CALL-1], [NFR-11] | [A-15] | L |
| P1-T11 | Slide view: navigation by keyboard and controls, steps, position in the URL, "slide N of M" | [UI-1], [UI-3], [UI-4], [UI-5], [UI-17] | [A-15] | M |
| P1-T12 | `codestage check` with text and JSON output | [CLI-4] | [A-1] | S |
| P1-T13 | `codestage elements` with text and JSON output | [CLI-6] | [A-5] | S |
| P1-T14 | Live reload and error overlay | [UI-12], [UI-13] | [A-16] | M |
| P1-T15 | Skill, first version: format rules, element reference, common mistakes | [AGT-1] | [A-5] | S |
| P1-T16 | Fixture files, valid and invalid, with snapshots. Example demo for all P1 elements | — | [A-19] | M |

**Tests:** one invalid fixture per validator rule; snapshot per valid fixture; path outside the root is refused; reload keeps the slide position.

**Exit criteria:**
- The example demo renders with code from files, diagrams, columns, tabs, callouts, and steps.
- `codestage check` reports each planted error of the invalid fixtures with the correct line.
- A syntax error in the demo file shows the overlay; the last valid version stays visible.
- An agent that reads the skill writes a static demo that passes `check`.

---

<a id="p2"></a>
## P2 — Command runs and output viewer

**Goal:** the presenter runs commands from a slide and sees the output in the best view.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P2-T1 | Command runner: start, environment, virtual environment, two streams, stop, time limit, size limit, shutdown | [RUN-1], [RUN-2], [RUN-3], [RUN-4], [RUN-5], [RUN-7], [RUN-8], [RUN-9], [RUN-12] | [A-10], [D-6] | L |
| P2-T2 | WebSocket run messages. A fixed run takes its command from the document. One active run per block | [SEC-4], [RUN-11], [RUN-13], [NFR-7] | [A-9] | M |
| P2-T3 | `run` block in the browser: command display, Run and Stop, state, elapsed time, live text with colours, failed state. Run state lives in the store | [EL-RUN-1], [EL-RUN-2], [EL-RUN-4], [EL-RUN-5], [RUN-6], [RUN-10], [OUT-1] | [A-15] | L |
| P2-T4 | Editable mode: input field, Reset, `Ctrl+Enter`. Option `--locked` | [EL-RUN-3], [SEC-5], [CLI-3] | [A-10] | M |
| P2-T5 | Output classifier in `shared` | [OUT-2] | [A-12] | S |
| P2-T6 | Views: tree, table, log; view switch; `view` attribute; standard error section | [OUT-3], [OUT-4], [OUT-5], [OUT-6], [OUT-7] | [A-12], [A-15] | L |
| P2-T7 | Large output: virtual lists, classification in a worker, search, copy | [OUT-8], [OUT-9] | [A-12], [R-5] | M |
| P2-T8 | `output` block from body and from file; YAML files | [EL-OUT-1], [EL-OUT-2], [EL-OUT-3] | [A-6] | S |
| P2-T9 | Secret masking with the line buffer | [SEC-7] | [A-14], [R-4] | M |

**Tests:** runner against the sample app (order of streams, stop kills child processes, time limit, 5 MB limit, environment order); classifier table of inputs; masker with a secret split across chunks; browser test for run, stop, and view switch.

**Exit criteria:**
- A `run` block streams the output of a slow Python command line by line.
- JSON output opens as a tree, a list of objects as a table, JSON Lines as a log.
- Stop ends a command and its child processes within 3 seconds.
- A token from the `envFile` never reaches the browser in clear text.

---

<a id="p3"></a>
## P3 — Rehearse and recordings

**Goal:** a demo cannot fail in front of the audience without a fallback.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P3-T1 | Recording store: key, file format, atomic write, lookup in the `run` resolver. Masked data only | [REH-1], [REH-3], [REH-4] | [A-13], [D-10] | M |
| P3-T2 | Save a recording after a passed live run of the unchanged command | [REH-2] | [A-13] | S |
| P3-T3 | `codestage rehearse`: checks, setup, runs in order, report, exit code, `--only`, `--no-setup`, `--json`, removal of unused recordings | [REH-7], [REH-9], [CLI-5] | [A-13] | L |
| P3-T4 | Setup commands in `rehearse`; Reset control in present mode | [REH-8] | [A-9], [A-10] | M |
| P3-T5 | Recording in the `run` block: banner after a failed run, "show recording" control, "Recorded" label with date | [REH-5], [REH-6] | [A-15] | M |
| P3-T6 | Add `.codestage/` to `.gitignore` in the template; document the choice | — | [R-7] | S |

**Tests:** key changes when the command changes; `rehearse` exit code for pass, fail, and time limit; browser test: a command that fails shows the banner and then the recording.

**Exit criteria:**
- `codestage rehearse examples/demo.mdx` prints the report and writes one recording per `run` block.
- After a change of the sample app that makes a command fail, the `run` block offers the recording, with the "Recorded" label.

---

<a id="p4"></a>
## P4 — Symbols, diffs, and references

**Goal:** show what changed, and refer to code in a way that does not go stale.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P4-T1 | Symbol lookup: selection by file type, hint with the names that exist. Python lookup with tree-sitter | [EL-CODE-3], [EL-CODE-7] | [A-6], [D-9] | M |
| P4-T2 | `diff` resolver: `git diff` with an argument list, parser, literal diff body, diagnostics | [EL-DIFF-1], [EL-DIFF-2], [EL-DIFF-4] | [A-6], [A-17] | M |
| P4-T3 | Diff viewer: unified and split, line numbers, syntax highlighting, file list, collapse | [EL-DIFF-3] | [A-15], [R-5] | L |
| P4-T4 | `Ref` component: resolver, chip, overlay with the code | [EL-REF-1], [EL-REF-2] | [A-6], [A-15] | M |
| P4-T5 | "Open in editor" for `code`, `diff`, and `Ref`; option `--editor` | [UI-15], [CLI-3] | [A-7] | S |
| P4-T6 | Watch referenced files and `.git/HEAD` | [UI-12] | [A-16] | S |
| P4-T7 | Symbol lookup for YAML and JSON files: key path, list item by number | [EL-CODE-8] | [A-6], [D-9] | M |
| P4-T8 | Symbol lookup for Markdown files: heading and its section | [EL-CODE-9] | [A-6], [D-9] | S |

**Tests:** Python symbol fixtures (nested class, decorators, `async`, missing symbol); key path fixtures for YAML and JSON (nested keys, list items, tabs, missing key); heading fixtures (nested headings, two equal headings, `#` in a code block); diff fixtures in a temporary git repository; a `range` that starts with `-` is refused.

**Exit criteria:**
- `code symbol=Class.method` shows the correct lines after lines are added above the method.
- `code file=config.yaml symbol=retry.delays` and `code file=README.md symbol="Usage"` show the correct lines.
- `diff range=main..HEAD` shows the changes of the example repository in both views.
- A click on a `Ref` shows the code and opens VS Code at the line.

---

<a id="p5"></a>
## P5 — Interactive terminal

**Goal:** a real shell in a slide, with no effect on machines where it cannot run.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P5-T1 | `node-pty` as optional dependency; load at start in a `try` block; capability flag; permission fix for `spawn-helper` on macOS | [NFR-5], [NFR-10], [EL-TERM-5] | [A-11], [D-7] | M |
| P5-T2 | Terminal sessions and WebSocket messages; prefill; Restart; end on disconnect | [EL-TERM-1], [EL-TERM-2], [EL-TERM-3] | [A-11], [A-9] | M |
| P5-T3 | xterm.js in the browser: lazy load, fit, resize, theme, font scale; the instance survives slide changes; page shortcuts do not act in the terminal | [EL-TERM-4], [UI-14] | [A-11], [A-15] | L |
| P5-T4 | `--locked` refuses `term.open` and hides the block controls | [SEC-5] | [A-17] | S |
| P5-T5 | Verification on the company Mac: install, start a terminal, record the result in this plan | [NFR-4] | [R-1] | S |

**Tests:** session start and end; resize; fallback display with `node-pty` removed; browser test that types a command and reads the output.

**Exit criteria:**
- A `terminal` block runs an interactive Python program that asks for input.
- With `node-pty` not installed, the server starts, all other blocks work, and the `terminal` block shows its message.
- The result of P5-T5 is known and written down.

**Result of P5-T5 (verification log):**

| Machine | Result | Date |
|---|---|---|
| Linux x64, Node.js 24.4 (development machine) | `node-pty` 1.1.0 has no prebuilt binary for Linux. Its install script falls back to `node-gyp rebuild`, which needs `g++`, `make`, and Python. After the build, a `terminal` block runs `python3 -m importer ask`; the browser test passes | 2026-12-17 |
| Package contents, checked on Linux | `node-pty` 1.1.0 ships prebuilt binaries in `prebuilds/darwin-arm64` and `prebuilds/darwin-x64`: `pty.node` (a Mach-O bundle) and `spawn-helper` (a Mach-O executable). So `npm install` on macOS needs no compiler ([NFR-5]). The package stores `spawn-helper` without the execute bit; `loadPty` sets it before the first load. npm unpacks the binaries itself, so macOS gives them no quarantine attribute. A company policy tool (for example an allow list of binaries) can still block them: only the Mac test answers this | 2026-12-17 |
| GitHub CI, macOS 26 on Apple Silicon (`macos-latest`), Node.js 22 | `npm ci` installs the prebuilt `node-pty` binary; no compiler runs (the log has no `node-gyp` step). The fresh-clone test prints "terminal: available". All unit tests and all 31 Chromium browser tests pass, including the terminal tests. Runs 50126814294 and 50131454662 of https://github.com/romansop/codestage. A run between them showed a race in the terminal prefill on the slower runner; [A-11] describes the fix | 2026-12-17 |
| Company Mac | Deferred to the owner of the Mac (decision of 2026-12-17). Steps: `git clone https://github.com/romansop/codestage.git`, `cd codestage`, `npm install`, `npm link`, `npm run test:install`; then `codestage examples/demo.mdx` and open the last slide. Record here: does the terminal start, or which message does the block show? | Deferred |

---

<a id="p6"></a>
## P6 — Presenting features

**Goal:** comfortable presenting on a shared screen.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P6-T1 | Scroll view with outline; switch that keeps the position | [UI-2] | [A-15] | M |
| P6-T2 | Overview grid | [UI-6] | [A-15] | M |
| P6-T3 | Presenter window: notes, next slide, timer, clock; synchronisation in both directions | [UI-7] | [A-15] | L |
| P6-T4 | Full screen for each block; pan and zoom for diagrams | [UI-8], [UI-9] | [A-15] | M |
| P6-T5 | Light and dark theme for all parts; font scale; settings kept between sessions | [UI-10], [UI-11] | [A-15] | M |
| P6-T6 | All shortcuts of the keyboard table; shortcuts that act in all cases; help overlay | [UI-14], [UI-16] | [A-15] | S |
| P6-T7 | Speed and browsers: measure the start with a demo of 30 slides; test in Chrome, Safari, and Firefox | [NFR-6], [NFR-9] | [A-19] | M |

**Tests:** browser tests for each view and for the presenter window; a measured start time in the test log.

**Exit criteria:**
- The presenter window follows the main window, and the main window follows the presenter window.
- Each block type is readable in both themes and in full screen.
- The first slide of the 30-slide demo is visible within 2 seconds.

**Result of P6-T7:** the browser test `tests/e2e/p6-presenting.spec.ts` builds a demo of 30 slides (code, YAML symbols, runs, diagrams, snippets). On the Linux development machine, its first slide is visible 466 ms (Chromium), 502 ms (Firefox), and 535 ms (WebKit) after the server process starts (2026-12-17). `npm run test:e2e:all` runs all 30 browser tests in Chromium, Firefox, and WebKit, the engine of Safari: 90 of 90 pass. Edge uses the engine of Chromium. Safari itself on the Mac is not tested yet.

---

<a id="p7"></a>
## P7 — Agent skill, installation, release

**Goal:** an agent writes a good demo with no help, and a colleague installs Codestage from the git repository.

| ID | Task | Implements | Design | Size |
|---|---|---|---|---|
| P7-T1 | Final skill. The element reference is generated from the registry; a test compares them | [AGT-1], [AGT-2] | [A-5] | M |
| P7-T2 | `codestage init` with the template; `codestage skill --install` | [CLI-7], [CLI-8] | [A-18] | S |
| P7-T3 | Agent trial: a new agent session, with only the skill, writes a demo of the sample app. Record each error. Improve the skill and the diagnostic hints. Repeat until the acceptance test passes | [AGT-4] | [R-2] | L |
| P7-T4 | Complete browser test suite; continuous integration on Linux and macOS | — | [A-19] | L |
| P7-T5 | Installation verification from a fresh clone on Linux and on the Mac: no administrator rights, no compiler on macOS, no network requests in present mode | [NFR-2], [NFR-4], [NFR-5], [NFR-8], [NFR-12] | [A-18] | M |
| P7-T6 | Update path: the script `npm run update`; installation and update instructions | [NFR-12] | [A-18], [R-8] | S |
| P7-T7 | README with installation, a first demo, and the security notes | — | — | S |
| P7-T8 | Images: Markdown image syntax for screenshots and pictures from project files, as `data:` URLs in the document; registry entry; a screenshot slide in the tour. Added after the first review of the tour | [EL-IMG-1], [EL-IMG-2], [EL-IMG-3], [EL-IMG-4], [EL-IMG-5] | [A-6], [A-7], [A-15] | S |
| P7-T9 | Agent guide: `/llms.txt` and `/llms-full.txt` in present mode, built from the skill, the registry, the shared shortcut table, and the example demo; served without the cookie; an agent trial with only the guide | [AGT-5], [SEC-2] | [A-8], [A-17] | S |

**Exit criteria:**
- The acceptance test of [AGT-4] passes.
- A machine with only Node.js and git installs Codestage with `git clone`, `npm install`, and `npm link`. Then `codestage init demo.mdx` and `codestage demo.mdx` work with no other step.
- All tests pass on Linux and macOS.

**Result of P7 (2026-12-17):**

| Task | Result |
|---|---|
| P7-T1 | The skill has a table "Choosing elements", the rules for the project root, the size of a slide, `diff` ranges, and the warnings of `check`. `tests/unit/registry.test.ts` fails when the element reference in the skill differs from the registry |
| P7-T2 | `codestage init` and `codestage skill` work; `tests/integration/init.test.ts` tests them. The template passes `check` in an empty folder |
| P7-T3 | Second agent trial: a new agent session with only the skill wrote a demo of 7 slides and 11 blocks for a git copy of the sample app. `check` passed on the first run, `rehearse` passed 4 of 4 runs on the first run. The acceptance test of [AGT-4] passes. The agent listed its guesses (diff range, `expect` for unexpected failures, the Python program name, the project root, `<Step>` with blocks, slide size); the skill now answers each |
| P7-T4 | `.github/workflows/ci.yml` runs type check, lint, document check, unit tests, browser tests, and the installation test on Ubuntu and macOS. The first run (50126814294, https://github.com/romansop/codestage) passed on both. It showed one defect: a clean installation with npm 10 rewrites `package-lock.json`, so `--version` printed `-dirty` and `npm run update` could fail. Both are fixed ([A-18]). The second run showed a race on macOS: the terminal prefill, written after a fixed 150 ms, mixed with typed input. The server now waits for the prompt and orders the input ([A-11]). Run 50131454662 (commit `358f553`) passes all steps on Ubuntu and on macOS. The exit criterion "All tests pass on Linux and macOS" is met on the CI machines. `npm run test:e2e:all` passes 90 of 90 tests in Chromium, Firefox, and WebKit on Linux |
| P7-T5 | Linux: `npm run test:install` clones, installs, runs `check`, then `init`, `check`, and present mode in an empty folder. `tests/e2e/p7-offline.spec.ts` shows that the page makes no request to another machine ([NFR-8]). macOS (GitHub CI, Apple Silicon): the same installation test passes; no administrator rights and no compiler. On the macOS runner, the first slide of 30 shows after 759 ms. Company Mac: deferred to the owner of the Mac (see the steps of P5-T5) |
| P7-T6 | `npm run update` runs `git pull --ff-only` and `npm install`. The README describes installation and update |
| P7-T7 | `README.md`: installation, a first demo, the agent skill, the shortcuts, the security notes |
| P7-T8 | Images work as specified in section 6.9; `tests/integration/images.test.ts` and `tests/e2e/p7-images.spec.ts` test them. The tour has a screenshot slide |
| P7-T9 | Third agent trial (2026-12-17): a new agent session got only the address of `/llms.txt` and a git copy of the sample app. It wrote a demo of 8 slides with a diff, code by symbol, a diagram, an image that it drew itself, a table, and live runs. `check` passed on the first run, `rehearse` passed 2 of 2 runs on the first run. From its notes, the guide now puts the template and the common mistakes after the steps, shows a sample diagnostic, has a `table` entry, and says what to do when the sprint broke a command |

---

<a id="p-later"></a>
## Backlog (after version 1)

Suggested order, by value for a demo and by cost.

| Order | Item | Requirement | Note |
|---|---|---|---|
| 1 | Export to one HTML file | [LAT-6] | Low cost: the document model is JSON ([D-3]) |
| 2 | Screenshot command for agents | [LAT-7] | Uses Playwright, which the tests already need |
| 3 | Compare runs | [LAT-3] | Uses the runner and the diff viewer |
| 4 | Test result view | [LAT-2] | Parser for pytest result files |
| 5 | Chart block | [LAT-1] | New rendering library |
| 6 | Code walkthrough | [LAT-5] | Extension of `code` and `Step` |
| 7 | File tree block | [LAT-4] | Uses `git diff --stat` |
| 8 | Symbols for more languages | [LAT-10] | One grammar file per language ([D-9]) |
| 9 | More run options | [LAT-11] | Pseudo-terminal mode needs [P5] |
| 10 | Replay with timing | [LAT-12] | The recording format already stores the timing ([A-13]) |
| 11 | Demo index | [LAT-8] | |
| 12 | Custom components | [LAT-9] | Extension point is the registry ([D-5]) |
| 13 | Ticket references, HTTP block, parameter forms | [LAT-13] | |
| 14 | Windows | [LAT-14] | Process groups and shells differ |
| 15 | Rendered Markdown view | [LAT-15] | The pipeline already renders Markdown |
| 16 | Distribution through an npm registry | [LAT-16] | No code change ([D-12]) |

---

## 3. Requirement coverage

| Requirements | Phase |
|---|---|
| [FMT-1] to [FMT-11] | [P1] |
| [EL-SNIP-1], [EL-SNIP-2], [EL-CODE-1], [EL-CODE-2], [EL-CODE-4] to [EL-CODE-6], [EL-MMD-1] to [EL-MMD-3], [EL-COL-1], [EL-TABS-1], [EL-STEP-1], [EL-CALL-1], [EL-NOTES-1] | [P1] |
| [EL-RUN-1] to [EL-RUN-5], [EL-OUT-1] to [EL-OUT-3] | [P2] |
| [EL-CODE-3], [EL-CODE-7] to [EL-CODE-9], [EL-DIFF-1] to [EL-DIFF-4], [EL-REF-1], [EL-REF-2] | [P4] |
| [EL-TERM-1] to [EL-TERM-5] | [P5] |
| [EL-IMG-1] to [EL-IMG-5] | [P7] |
| [RUN-1] to [RUN-13], [OUT-1] to [OUT-9] | [P2] |
| [REH-1] to [REH-9] | [P3] |
| [UI-1], [UI-3], [UI-4], [UI-5], [UI-13], [UI-17] | [P1] |
| [UI-12] | [P1], [P4] |
| [UI-15] | [P4] |
| [UI-2], [UI-6] to [UI-11], [UI-16] | [P6] |
| [UI-14] | [P5], [P6] |
| [CLI-1], [CLI-2], [CLI-9] | [P0] |
| [CLI-4], [CLI-6] | [P1] |
| [CLI-3] | [P2], [P4] |
| [CLI-5] | [P3] |
| [CLI-7], [CLI-8] | [P7] |
| [AGT-1], [AGT-2] | [P1], [P7] |
| [AGT-3] | [P1] |
| [AGT-4], [AGT-5] | [P7] |
| [SEC-1], [SEC-3] | [P0] |
| [SEC-2] | [P0], [P7] |
| [SEC-6] | [P1] |
| [SEC-4], [SEC-7] | [P2] |
| [SEC-5] | [P2], [P5] |
| [NFR-1], [NFR-3] | [P0] |
| [NFR-2], [NFR-8], [NFR-12] | [P0], [P7] |
| [NFR-11] | [P1] |
| [NFR-7] | [P2] |
| [NFR-4], [NFR-5] | [P5], [P7] |
| [NFR-10] | [P5] |
| [NFR-6], [NFR-9] | [P6] |
| [LAT-1] to [LAT-16] | [P-LATER] |

---

## 4. Decisions

### 4.1 Decided

| ID | Decision | Result | Date |
|---|---|---|---|
| Q-2 | Distribution | Installation from a git clone ([NFR-12], [D-12]). An npm registry is a later option ([LAT-16]) | 2026-12-17 |
| Q-3 | Default editor for "open in editor" ([UI-15]) | VS Code | 2026-12-17 |
| Q-5 | File types with full support | Python, YAML, JSON, and Markdown in version 1 ([EL-CODE-7], [EL-CODE-8], [EL-CODE-9]). Other languages later ([LAT-10]) | 2026-12-17 |

### 4.2 Open

Each open decision has a default. Work continues with the default until you decide otherwise.

| ID | Decision | Default | Needed before |
|---|---|---|---|
| Q-1 | Does `node-pty` run on the company Mac? ([R-1]) | Assume yes. The terminal is optional in all cases. On a standard Mac (GitHub CI) it runs. The test on the company Mac is deferred | [P5] |
| Q-4 | Are recordings committed to git or ignored? ([R-7]) | Ignored | [P3] |
| Q-6 | Do `npm install` and the build run on the company Mac? ([R-8], [R-9]) | Assume yes. They run on a standard Mac with no administrator rights (GitHub CI). The test on the company Mac is deferred; see P5-T5 | End of [P0] |

Test for Q-1, on the Mac:

```bash
mkdir ~/pty-test && cd ~/pty-test && npm init -y && npm i node-pty@1.1.0
chmod +x node_modules/node-pty/prebuilds/darwin-*/spawn-helper
node -e "const p=require('node-pty').spawn('zsh',['-c','echo pty-ok'],{});p.onData(d=>process.stdout.write(d))"
```

The test passes when it prints `pty-ok`.

<!-- link definitions: generated, do not edit below this line -->

[A-1]: ARCHITECTURE.md#a-1
[A-2]: ARCHITECTURE.md#a-2
[A-3]: ARCHITECTURE.md#a-3
[A-4]: ARCHITECTURE.md#a-4
[A-5]: ARCHITECTURE.md#a-5
[A-6]: ARCHITECTURE.md#a-6
[A-7]: ARCHITECTURE.md#a-7
[A-8]: ARCHITECTURE.md#a-8
[A-9]: ARCHITECTURE.md#a-9
[A-10]: ARCHITECTURE.md#a-10
[A-11]: ARCHITECTURE.md#a-11
[A-12]: ARCHITECTURE.md#a-12
[A-13]: ARCHITECTURE.md#a-13
[A-14]: ARCHITECTURE.md#a-14
[A-15]: ARCHITECTURE.md#a-15
[A-16]: ARCHITECTURE.md#a-16
[A-17]: ARCHITECTURE.md#a-17
[A-18]: ARCHITECTURE.md#a-18
[A-19]: ARCHITECTURE.md#a-19
[A-21]: ARCHITECTURE.md#a-21
[AGT-1]: SPECIFICATION.md#agt-1
[AGT-2]: SPECIFICATION.md#agt-2
[AGT-3]: SPECIFICATION.md#agt-3
[AGT-4]: SPECIFICATION.md#agt-4
[AGT-5]: SPECIFICATION.md#agt-5
[CLI-1]: SPECIFICATION.md#cli-1
[CLI-2]: SPECIFICATION.md#cli-2
[CLI-3]: SPECIFICATION.md#cli-3
[CLI-4]: SPECIFICATION.md#cli-4
[CLI-5]: SPECIFICATION.md#cli-5
[CLI-6]: SPECIFICATION.md#cli-6
[CLI-7]: SPECIFICATION.md#cli-7
[CLI-8]: SPECIFICATION.md#cli-8
[CLI-9]: SPECIFICATION.md#cli-9
[D-1]: ARCHITECTURE.md#d-1
[D-2]: ARCHITECTURE.md#d-2
[D-3]: ARCHITECTURE.md#d-3
[D-4]: ARCHITECTURE.md#d-4
[D-5]: ARCHITECTURE.md#d-5
[D-6]: ARCHITECTURE.md#d-6
[D-7]: ARCHITECTURE.md#d-7
[D-8]: ARCHITECTURE.md#d-8
[D-9]: ARCHITECTURE.md#d-9
[D-10]: ARCHITECTURE.md#d-10
[D-11]: ARCHITECTURE.md#d-11
[D-12]: ARCHITECTURE.md#d-12
[EL-CALL-1]: SPECIFICATION.md#el-call-1
[EL-CODE-1]: SPECIFICATION.md#el-code-1
[EL-CODE-2]: SPECIFICATION.md#el-code-2
[EL-CODE-3]: SPECIFICATION.md#el-code-3
[EL-CODE-4]: SPECIFICATION.md#el-code-4
[EL-CODE-5]: SPECIFICATION.md#el-code-5
[EL-CODE-6]: SPECIFICATION.md#el-code-6
[EL-CODE-7]: SPECIFICATION.md#el-code-7
[EL-CODE-8]: SPECIFICATION.md#el-code-8
[EL-CODE-9]: SPECIFICATION.md#el-code-9
[EL-COL-1]: SPECIFICATION.md#el-col-1
[EL-DIFF-1]: SPECIFICATION.md#el-diff-1
[EL-DIFF-2]: SPECIFICATION.md#el-diff-2
[EL-DIFF-3]: SPECIFICATION.md#el-diff-3
[EL-DIFF-4]: SPECIFICATION.md#el-diff-4
[EL-IMG-1]: SPECIFICATION.md#el-img-1
[EL-IMG-2]: SPECIFICATION.md#el-img-2
[EL-IMG-3]: SPECIFICATION.md#el-img-3
[EL-IMG-4]: SPECIFICATION.md#el-img-4
[EL-IMG-5]: SPECIFICATION.md#el-img-5
[EL-MMD-1]: SPECIFICATION.md#el-mmd-1
[EL-MMD-2]: SPECIFICATION.md#el-mmd-2
[EL-MMD-3]: SPECIFICATION.md#el-mmd-3
[EL-NOTES-1]: SPECIFICATION.md#el-notes-1
[EL-OUT-1]: SPECIFICATION.md#el-out-1
[EL-OUT-2]: SPECIFICATION.md#el-out-2
[EL-OUT-3]: SPECIFICATION.md#el-out-3
[EL-REF-1]: SPECIFICATION.md#el-ref-1
[EL-REF-2]: SPECIFICATION.md#el-ref-2
[EL-RUN-1]: SPECIFICATION.md#el-run-1
[EL-RUN-2]: SPECIFICATION.md#el-run-2
[EL-RUN-3]: SPECIFICATION.md#el-run-3
[EL-RUN-4]: SPECIFICATION.md#el-run-4
[EL-RUN-5]: SPECIFICATION.md#el-run-5
[EL-SNIP-1]: SPECIFICATION.md#el-snip-1
[EL-SNIP-2]: SPECIFICATION.md#el-snip-2
[EL-STEP-1]: SPECIFICATION.md#el-step-1
[EL-TABS-1]: SPECIFICATION.md#el-tabs-1
[EL-TERM-1]: SPECIFICATION.md#el-term-1
[EL-TERM-2]: SPECIFICATION.md#el-term-2
[EL-TERM-3]: SPECIFICATION.md#el-term-3
[EL-TERM-4]: SPECIFICATION.md#el-term-4
[EL-TERM-5]: SPECIFICATION.md#el-term-5
[FMT-1]: SPECIFICATION.md#fmt-1
[FMT-2]: SPECIFICATION.md#fmt-2
[FMT-3]: SPECIFICATION.md#fmt-3
[FMT-4]: SPECIFICATION.md#fmt-4
[FMT-5]: SPECIFICATION.md#fmt-5
[FMT-6]: SPECIFICATION.md#fmt-6
[FMT-7]: SPECIFICATION.md#fmt-7
[FMT-8]: SPECIFICATION.md#fmt-8
[FMT-9]: SPECIFICATION.md#fmt-9
[FMT-10]: SPECIFICATION.md#fmt-10
[FMT-11]: SPECIFICATION.md#fmt-11
[LAT-1]: SPECIFICATION.md#lat-1
[LAT-2]: SPECIFICATION.md#lat-2
[LAT-3]: SPECIFICATION.md#lat-3
[LAT-4]: SPECIFICATION.md#lat-4
[LAT-5]: SPECIFICATION.md#lat-5
[LAT-6]: SPECIFICATION.md#lat-6
[LAT-7]: SPECIFICATION.md#lat-7
[LAT-8]: SPECIFICATION.md#lat-8
[LAT-9]: SPECIFICATION.md#lat-9
[LAT-10]: SPECIFICATION.md#lat-10
[LAT-11]: SPECIFICATION.md#lat-11
[LAT-12]: SPECIFICATION.md#lat-12
[LAT-13]: SPECIFICATION.md#lat-13
[LAT-14]: SPECIFICATION.md#lat-14
[LAT-15]: SPECIFICATION.md#lat-15
[LAT-16]: SPECIFICATION.md#lat-16
[NFR-1]: SPECIFICATION.md#nfr-1
[NFR-2]: SPECIFICATION.md#nfr-2
[NFR-3]: SPECIFICATION.md#nfr-3
[NFR-4]: SPECIFICATION.md#nfr-4
[NFR-5]: SPECIFICATION.md#nfr-5
[NFR-6]: SPECIFICATION.md#nfr-6
[NFR-7]: SPECIFICATION.md#nfr-7
[NFR-8]: SPECIFICATION.md#nfr-8
[NFR-9]: SPECIFICATION.md#nfr-9
[NFR-10]: SPECIFICATION.md#nfr-10
[NFR-11]: SPECIFICATION.md#nfr-11
[NFR-12]: SPECIFICATION.md#nfr-12
[OUT-1]: SPECIFICATION.md#out-1
[OUT-2]: SPECIFICATION.md#out-2
[OUT-3]: SPECIFICATION.md#out-3
[OUT-4]: SPECIFICATION.md#out-4
[OUT-5]: SPECIFICATION.md#out-5
[OUT-6]: SPECIFICATION.md#out-6
[OUT-7]: SPECIFICATION.md#out-7
[OUT-8]: SPECIFICATION.md#out-8
[OUT-9]: SPECIFICATION.md#out-9
[P-LATER]: #p-later
[P0]: #p0
[P1]: #p1
[P2]: #p2
[P3]: #p3
[P4]: #p4
[P5]: #p5
[P6]: #p6
[P7]: #p7
[R-1]: ARCHITECTURE.md#r-1
[R-2]: ARCHITECTURE.md#r-2
[R-3]: ARCHITECTURE.md#r-3
[R-4]: ARCHITECTURE.md#r-4
[R-5]: ARCHITECTURE.md#r-5
[R-6]: ARCHITECTURE.md#r-6
[R-7]: ARCHITECTURE.md#r-7
[R-8]: ARCHITECTURE.md#r-8
[R-9]: ARCHITECTURE.md#r-9
[REH-1]: SPECIFICATION.md#reh-1
[REH-2]: SPECIFICATION.md#reh-2
[REH-3]: SPECIFICATION.md#reh-3
[REH-4]: SPECIFICATION.md#reh-4
[REH-5]: SPECIFICATION.md#reh-5
[REH-6]: SPECIFICATION.md#reh-6
[REH-7]: SPECIFICATION.md#reh-7
[REH-8]: SPECIFICATION.md#reh-8
[REH-9]: SPECIFICATION.md#reh-9
[RUN-1]: SPECIFICATION.md#run-1
[RUN-2]: SPECIFICATION.md#run-2
[RUN-3]: SPECIFICATION.md#run-3
[RUN-4]: SPECIFICATION.md#run-4
[RUN-5]: SPECIFICATION.md#run-5
[RUN-6]: SPECIFICATION.md#run-6
[RUN-7]: SPECIFICATION.md#run-7
[RUN-8]: SPECIFICATION.md#run-8
[RUN-9]: SPECIFICATION.md#run-9
[RUN-10]: SPECIFICATION.md#run-10
[RUN-11]: SPECIFICATION.md#run-11
[RUN-12]: SPECIFICATION.md#run-12
[RUN-13]: SPECIFICATION.md#run-13
[SEC-1]: SPECIFICATION.md#sec-1
[SEC-2]: SPECIFICATION.md#sec-2
[SEC-3]: SPECIFICATION.md#sec-3
[SEC-4]: SPECIFICATION.md#sec-4
[SEC-5]: SPECIFICATION.md#sec-5
[SEC-6]: SPECIFICATION.md#sec-6
[SEC-7]: SPECIFICATION.md#sec-7
[UI-1]: SPECIFICATION.md#ui-1
[UI-2]: SPECIFICATION.md#ui-2
[UI-3]: SPECIFICATION.md#ui-3
[UI-4]: SPECIFICATION.md#ui-4
[UI-5]: SPECIFICATION.md#ui-5
[UI-6]: SPECIFICATION.md#ui-6
[UI-7]: SPECIFICATION.md#ui-7
[UI-8]: SPECIFICATION.md#ui-8
[UI-9]: SPECIFICATION.md#ui-9
[UI-10]: SPECIFICATION.md#ui-10
[UI-11]: SPECIFICATION.md#ui-11
[UI-12]: SPECIFICATION.md#ui-12
[UI-13]: SPECIFICATION.md#ui-13
[UI-14]: SPECIFICATION.md#ui-14
[UI-15]: SPECIFICATION.md#ui-15
[UI-16]: SPECIFICATION.md#ui-16
[UI-17]: SPECIFICATION.md#ui-17
