// diff resolver (EL-DIFF-1, EL-DIFF-2, EL-DIFF-4, A-17): git diff with an argument list, never a shell.
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import parseDiff from 'parse-diff';
import type { DiffFile, DiffHunk, DiffLine, Token } from '../../shared/model';
import { ensureLanguage, highlightLines, languageForFile } from '../highlight';
import type { SourceBlock } from '../pipeline/types';
import { type ResolveContext, type Resolved, checkProjectFile, diag, editorUrl, errorBlock, num, str } from './context';

const MAX_DIFF_BYTES = 8 * 1024 * 1024;

function git(args: string[], cwd: string): Promise<{ ok: boolean; out: string; err: string; missing: boolean }> {
  return new Promise((resolveP) => {
    execFile('git', args, { cwd, maxBuffer: MAX_DIFF_BYTES, timeout: 15_000, env: { ...process.env, GIT_PAGER: 'cat', LC_ALL: 'C' } }, (error, stdout, stderr) => {
      const missing = (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';
      resolveP({ ok: !error, out: String(stdout), err: String(stderr), missing });
    });
  });
}

/** Highlights one side of a hunk as one text, so that multi-line strings keep their colours. */
async function sideTokens(lines: string[], lang: string): Promise<Token[][]> {
  if (!lines.length) return [];
  const hl = await highlightLines(lines.join('\n'), lang);
  return hl.map((l) => l.tokens);
}

const stripMarker = (content: string) => (content.length ? content.slice(1) : '');

async function toFiles(text: string, ctx: ResolveContext, fromGit: boolean): Promise<DiffFile[]> {
  const parsed = parseDiff(text);
  const files: DiffFile[] = [];
  for (const f of parsed) {
    const from = f.from && f.from !== '/dev/null' ? f.from : undefined;
    const to = f.to && f.to !== '/dev/null' ? f.to : undefined;
    const path = to ?? from ?? 'unknown';
    const status: DiffFile['status'] = f.new ? 'added' : f.deleted ? 'deleted' : from && to && from !== to ? 'renamed' : 'modified';
    const { lang } = await ensureLanguage(languageForFile(path));
    const hunks: DiffHunk[] = [];
    for (const chunk of f.chunks) {
      // New side: context and added lines. Old side: context and deleted lines.
      const newSide: string[] = [];
      const oldSide: string[] = [];
      for (const c of chunk.changes) {
        const t = stripMarker(c.content);
        if (c.type !== 'del') newSide.push(t);
        if (c.type !== 'add') oldSide.push(t);
      }
      const [newTok, oldTok] = await Promise.all([sideTokens(newSide, lang), sideTokens(oldSide, lang)]);
      let ni = 0;
      let oi = 0;
      const lines: DiffLine[] = [];
      for (const c of chunk.changes) {
        if (c.type === 'normal') {
          lines.push({ kind: 'ctx', oldNo: c.ln1, newNo: c.ln2, tokens: newTok[ni] ?? [] });
          ni++;
          oi++;
        } else if (c.type === 'add') {
          lines.push({ kind: 'add', newNo: c.ln, tokens: newTok[ni] ?? [] });
          ni++;
        } else {
          lines.push({ kind: 'del', oldNo: c.ln, tokens: oldTok[oi] ?? [] });
          oi++;
        }
      }
      hunks.push({ header: chunk.content, lines });
    }
    const file: DiffFile = {
      path,
      status,
      additions: f.additions,
      deletions: f.deletions,
      // No hunks: a binary file, or a change of mode only. A pure rename has no hunks either.
      binary: f.chunks.length === 0 && status !== 'renamed',
      hunks,
    };
    if (from && to && from !== to) file.oldPath = from;
    // "Open in editor" for a file that exists in the working tree (UI-15).
    if (fromGit && status !== 'deleted') {
      const check = checkProjectFile(ctx.root, path);
      if (check.ok) {
        const first = hunks[0]?.lines.find((l) => l.kind !== 'del')?.newNo ?? 1;
        file.editorUrl = editorUrl(ctx.editor, check.abs, first);
      }
    }
    files.push(file);
  }
  return files;
}

export async function resolveDiff(src: SourceBlock, ctx: ResolveContext): Promise<Resolved> {
  const range = str(src.attrs.range);
  const view = (str(src.attrs.view) as 'unified' | 'split' | undefined) ?? 'unified';
  const title = str(src.attrs.title);
  const fail = (message: string, hint: string, rule = 'diff-git') => errorBlock(src, [diag(src, { severity: 'error', rule, message, hint })]);

  if (!range) {
    // A literal unified diff (EL-DIFF-2).
    const files = await toFiles(src.body, ctx, false);
    if (!files.length || files.every((f) => f.hunks.length === 0)) {
      return fail(
        'The body of the diff block is not a unified diff',
        'Put the output of "git diff" in the body: lines that start with "diff --git", "---", "+++", and "@@". Or use range=main..HEAD.',
        'diff-body',
      );
    }
    return { block: { type: 'diff', id: src.id, title, view, files, line: src.line }, diagnostics: [] };
  }

  // From git (EL-DIFF-1). The validator refused a range that starts with "-"; --end-of-options is a second guard (A-17).
  const files = (str(src.attrs.file) ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const f of files) {
    const check = checkProjectFile(ctx.root, f, { mustExist: false });
    if (!check.ok) return fail(check.message, check.hint, 'file');
  }
  const context = num(src.attrs.context) ?? 3;
  // Reload after a commit, checkout, or reset (UI-12): HEAD and the reference log of HEAD.
  const gitDir = await git(['rev-parse', '--absolute-git-dir'], ctx.root);
  if (gitDir.missing) return fail('git is not installed or not in PATH', 'Install git, or show the changes with a literal diff in the body.');
  if (!gitDir.ok) {
    // Outside a repository, git diff compares two paths instead, so ask first.
    return fail(`The project root is not in a git repository: ${ctx.root}`, 'Set root in the front matter to a folder of the repository, or use a literal diff in the body.');
  }
  const dir = gitDir.out.trim();
  ctx.watch.add(resolve(dir, 'HEAD'));
  ctx.watch.add(resolve(dir, 'logs', 'HEAD'));
  // --relative: paths and scope follow the project root, as all other paths of the demo file do.
  const args = ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '--relative', `-U${context}`, '--end-of-options', range, '--', ...files.map((f) => resolve(ctx.root, f))];
  const r = await git(args, ctx.root);
  if (!r.ok) {
    const first = r.err.split('\n').find((l) => l.trim()) ?? 'git diff failed';
    return fail(`git cannot read the range "${range}": ${first.replace(/^fatal:\s*/, '')}`, 'Use a range that exists, for example main..HEAD, HEAD~1, or a commit hash. Run "git log --oneline" to see the commits.');
  }
  if (!r.out.trim()) {
    return fail(
      `The range "${range}" has no changes${files.length ? ` in ${files.join(', ')}` : ''}`,
      'Check the range and the file filter. "main..HEAD" shows the commits of this branch that main does not have.',
    );
  }
  const parsed = await toFiles(r.out, ctx, true);
  return { block: { type: 'diff', id: src.id, title: title ?? range, view, range, files: parsed, line: src.line }, diagnostics: [] };
}
