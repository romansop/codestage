# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## State of the repository

The repository is in the design stage. It contains three documents and no code. There is no `package.json`, so no build, lint, or test command exists yet.

Phase P0 of the plan creates the toolchain with the npm scripts `dev`, `build`, `test`, `lint`, and `typecheck` (tests use Vitest; browser tests use Playwright). When P0 lands, replace this section with the real commands, including how to run one test.

## What Codestage is

Codestage is a local tool for sprint demo presentations, built with Node.js and TypeScript. An agent or a developer writes one compact `.mdx` demo file. Codestage renders it in the browser with real source code, diagrams, and live command runs. The demos present Python command-line apps whose files are mainly Python, YAML, JSON, and Markdown.

## The three documents

| File | Answers | IDs defined there |
|---|---|---|
| `docs/SPECIFICATION.md` | What the tool does; the demo file format | Requirements: `FMT-`, `EL-*-`, `RUN-`, `OUT-`, `REH-`, `UI-`, `CLI-`, `AGT-`, `SEC-`, `NFR-`, `LAT-` |
| `docs/ARCHITECTURE.md` | How it is built | Sections `A-`, decisions `D-`, risks `R-` |
| `docs/IMPLEMENTATION_PLAN.md` | In which order | Phases `P0`–`P7`, `P-LATER`; tasks `P2-T3`; decisions `Q-` |

Read the plan first to find the current phase and task. Each task row links to the requirements it implements and to the architecture sections that describe its design. Read those before writing code.

### Rules for editing the documents

- **IDs are stable.** Never renumber or reuse an ID. Add new IDs at the end of their group (for example `EL-CODE-9` came after `EL-CODE-6`).
- **Anchors.** An ID is defined with `<a id="run-7"></a>` (lower case) next to its bold name.
- **Links.** Text refers to an ID as `[RUN-7]`. Each file ends with a block of link definitions below the line `<!-- link definitions: generated, do not edit below this line -->`. Every `[ID]` used in a file needs one line there: `[RUN-7]: SPECIFICATION.md#run-7`, or `[RUN-7]: #run-7` inside the specification itself. The generator script is not in the repository; keep the block correct by hand, sorted, until a script is added.
- **Coverage.** Every requirement must appear in the "Implements" column of at least one plan task, and in the coverage table (plan section 3) with exactly the phases of those tasks.
- **Specification first.** If behaviour differs from the specification, change the specification in the same commit. A new or changed element must also be in the element registry.
- **Language.** The documents use Simplified Technical English: short sentences, active voice, one term per meaning.
- **Mermaid diagrams** in the documents must parse (`mermaid.parse`).

## Architecture in brief

The full design is in `docs/ARCHITECTURE.md`. These points span several sections and are easy to break.

- **One process, one port (D-1).** A Fastify server serves the built React application, the HTTP API, and one WebSocket. Vite is a build tool only; in development it runs as middleware inside the same server.
- **The server resolves everything; the browser only renders (D-3).** The document pipeline (A-6) has five steps: parse, validate, split into slides, resolve blocks, serialize. It produces one JSON `DemoDocument` (A-7). The commands `present`, `check`, and `rehearse` all run this same pipeline. The browser never reads files, and no HTTP route takes a file path.
- **The demo file is parsed, never executed (D-4).** The parser is `remark` with `micromark-extension-mdx-jsx` and `micromark-extension-mdx-md` only. Do not add `remark-mdx` or `@mdx-js/mdx`: the missing expression syntax is intended. It makes braces in text safe and removes any code path from the file format.
- **One element registry (D-5, A-5).** Each block and component is defined once in `src/shared/registry`. Validation, `codestage elements`, the agent skill, and the browser component map all come from it.
- **`run` uses pipes; `terminal` uses a pseudo-terminal (D-6, D-7).** Pipes keep standard output apart from standard error, which JSON detection needs. `node-pty` is an optional dependency, loaded in a `try` block. Nothing except the `terminal` block can depend on it.
- **Import borders (A-4).** `src/shared` imports nothing from `server` or `client`. `server` and `client` do not import each other.
- **Security invariants (A-17).** The server binds to `127.0.0.1` only and requires the session cookie and a matching `Origin`. For a fixed run the browser sends only the block ID; the server takes the command from its own document. In present mode no command starts without an action of the presenter.
- **Symbol lookup by file type (D-9).** tree-sitter (WebAssembly) for Python, the `yaml` library for YAML and JSON, the pipeline's Markdown parser for Markdown.

## Constraints that shape decisions

- **Target platform:** macOS on a company-managed machine with no administrator rights; Linux is the development platform. Do not add a dependency with native code. `node-pty` is the only exception, and it is optional.
- **Installation is from a git clone** (`git clone`, `npm install`, `npm link`). The `prepare` script builds during `npm install`. There is no publish step.
- **No network at run time.** The page loads no font, script, or style from another machine.
- **Node.js 22 or later.**

Risks R-1, R-8, and R-9 in the architecture are not yet settled: the company Mac may block native binaries from npm. P0 includes a fresh installation on the Mac to test this early.
