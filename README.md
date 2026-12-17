# Codestage

Codestage turns one Markdown file into a sprint demo in the browser. The demo shows real code from your project, diffs from git, diagrams, and commands that run live, with their output as text, a JSON tree, a table, or a log.

You write the demo, or an AI coding agent writes it for you. Codestage reads the code from the project files when the demo opens, so the slides stay current when the code changes.

````mdx
# How the retry works

```code file=importer/retry.py symbol=RetryPolicy.backoff
```

```run
python3 -m importer sync --dry-run --json
```
````

## Installation

You need Node.js 22.12 or later and git. You do not need administrator rights.

```sh
git clone <repository URL> codestage
cd codestage
npm install        # also builds Codestage
npm link           # makes the command "codestage" available
```

If `npm link` fails because the global npm folder is not writable, set a folder of your own once, then run `npm link` again:

```sh
npm config set prefix ~/.npm-global
export PATH="$HOME/.npm-global/bin:$PATH"   # add this line to ~/.zshrc
```

**Update:** in the `codestage` folder, run `npm run update`. It resets `package-lock.json` (another npm version can change it), then runs `git pull` and `npm install`.

**The terminal block** uses the optional library `node-pty`, which contains native code. If it does not install or load (for example, when the company blocks native binaries), all other features work and the `terminal` block shows its command only. `node -e "import('node-pty')"` in the `codestage` folder tells you whether it loads. On Linux, `npm install` builds it from source and needs `g++`, `make`, and Python.

## A first demo

```sh
cd my-project
codestage init demos/sprint.mdx      # writes a template and ignores recordings in git
codestage check demos/sprint.mdx     # validates the file: each problem has a line and a hint
codestage demos/sprint.mdx           # presents it in the browser
```

Before the meeting, run `codestage rehearse demos/sprint.mdx`. It runs each command and records the output. If a command fails in the meeting, the page offers the recording.

`codestage elements` lists all elements and their attributes. The full format is in [the specification](docs/SPECIFICATION.md).

### Let an agent write the demo

While `codestage <file>` runs, the server also serves a complete guide for AI agents at `http://127.0.0.1:4400/llms.txt` (the port of your server). It needs no sign-in and holds no data of your project. Tell the agent: "Read http://127.0.0.1:4400/llms.txt and build our sprint demo." The agent writes the file, and the open page updates on each save.

Without a running server, install the skill instead:

```sh
codestage skill --install    # copies the skill to .claude/skills/codestage/SKILL.md
```

Then ask the agent: "Write a sprint demo of the changes on this branch." The skill tells the agent how to write the file and to run `check` and `rehearse`. `codestage skill` without `--install` prints the skill, for agents that read it from another place.

## Presenting

| Key | Action |
|---|---|
| → , Space, ← | Next or previous step or slide |
| o | Overview of all slides |
| v | Slide view or scroll view |
| p | Presenter window: notes, next slide, timer |
| f | Full screen for the block under the pointer |
| r | Run the command of the block under the pointer |
| t | Light or dark theme |
| + , − , 0 | Font size |
| ? | All shortcuts |

Options of `codestage <file>`: `--port <n>` (default 4400), `--no-open`, `--locked` (no editable commands and no terminals), `--editor vscode|cursor|idea|<URL template>`.

## Security

Codestage runs commands on your machine, so it limits who can start them:

- The server listens on `127.0.0.1` only. Other machines cannot connect.
- The printed URL contains a random token. The browser exchanges it for a cookie; requests without the cookie are refused. The server also refuses requests from other web pages (it checks the `Host` and `Origin` headers).
- For a fixed command, the page sends only the block ID. The server takes the command from its own copy of the demo file, so a page cannot run a different command.
- No command starts without an action of the presenter: a click, a key, or Enter in a terminal.
- `--locked` turns off editable commands and terminals. Use it when you share the screen in an unknown audience.
- The server reads only the files that the demo refers to, inside the project root.
- Codestage masks secrets in the output before the page or a recording sees them: values of secret-like variables from `envFile` and `env` (names with `TOKEN`, `SECRET`, `PASSWORD`, `KEY`, …), common token formats, and the patterns in `mask`.
- The page loads no font, script, or style from the network.

A demo file is data, not a program: it cannot contain JavaScript. But its commands run with your rights. Read a demo file from another person before you present or rehearse it.

## Development

See [CLAUDE.md](CLAUDE.md) for the commands, and the three documents in `docs/`: [specification](docs/SPECIFICATION.md), [architecture](docs/ARCHITECTURE.md), and [implementation plan](docs/IMPLEMENTATION_PLAN.md).
