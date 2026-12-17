// Command-line interface (CLI-1 … CLI-9).
import { Command, InvalidArgumentError, Option } from 'commander';
import { versionInfo } from '../server/paths';
import { presentCommand } from './present';
import { runCheck } from './check';
import { runRehearse, type RehearseFlags } from './rehearse';
import { runElements } from './elements';
import { runInit, runSkill } from './init';

function parsePort(value: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new InvalidArgumentError('must be a port number from 1 to 65535');
  return n;
}

function parseEditor(value: string): string {
  if (['vscode', 'cursor', 'idea'].includes(value) || value.includes('{file}')) return value;
  throw new InvalidArgumentError('must be vscode, cursor, idea, or a URL template with {file} and {line}, for example "subl://open?url=file://{file}&line={line}"');
}


export function buildProgram(): Command {
  const v = versionInfo();
  const program = new Command();
  program
    .name('codestage')
    .description('Sprint demo presentations from one compact .mdx file: real code, diagrams, and live command runs.')
    .version(`codestage ${v.version} (commit ${v.commit ?? 'unknown'})`, '-V, --version', 'Print the version and the git commit')
    .showHelpAfterError();

  program
    .command('present', { isDefault: true })
    .description('Start present mode: start the server, print the URL, and open the browser')
    .argument('<file>', 'Demo file (.mdx)')
    .addOption(new Option('--port <n>', 'Port; the next free port is used when it is in use').default(4400).argParser(parsePort))
    .option('--no-open', 'Do not open the browser')
    .option('--locked', 'Turn off editable commands and terminals')
    .option('--editor <name>', 'Editor for "open in editor": vscode, cursor, idea, or a URL template with {file} and {line}', parseEditor, 'vscode')
    .addOption(new Option('--dev', 'Development mode: Vite middleware with hot reload').hideHelp())
    .action(presentCommand);

  program
    .command('check')
    .description('Validate the demo file and its references without running a command')
    .argument('<file>', 'Demo file (.mdx)')
    .option('--json', 'Print the diagnostics as JSON')
    .action(async (file: string, flags: { json?: boolean }) => {
      process.exitCode = await runCheck(file, flags);
    });

  program
    .command('rehearse')
    .description('Run the checks, the setup commands, and each run block; record the results')
    .argument('<file>', 'Demo file (.mdx)')
    .option('--only <id>', 'Run one block')
    .option('--no-setup', 'Skip the setup commands')
    .option('--json', 'Print the report as JSON')
    .action(async (file: string, flags: RehearseFlags) => {
      process.exitCode = await runRehearse(file, flags);
    });

  program
    .command('elements')
    .description('Print the reference of all elements, or of one element')
    .argument('[name]', 'Element name')
    .option('--json', 'Print the reference as JSON')
    .action((name: string | undefined, flags: { json?: boolean }) => {
      process.exitCode = runElements(name, flags);
    });

  program
    .command('init')
    .description('Write a template demo file')
    .argument('[file]', 'File to write', 'demo.mdx')
    .action((file: string) => {
      process.exitCode = runInit(file);
    });

  program
    .command('skill')
    .description('Print the agent skill, or install it into a project')
    .option('--install [folder]', 'Copy the skill into this folder (default .claude/skills/codestage)')
    .action((flags: { install?: string | boolean }) => {
      process.exitCode = runSkill(flags);
    });

  return program;
}

await buildProgram().parseAsync(process.argv);
